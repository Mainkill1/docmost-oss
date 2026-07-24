import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { generateJitteredKeyBetween } from 'fractional-indexing-jittered';
import { v4 as uuidv4 } from 'uuid';
import { QueueJob, QueueName } from '../../../integrations/queue/constants';
import { IBasePropertyConvertJob } from '../../../integrations/queue/constants/queue.interface';
import {
  generateBasePropertyId,
  generateBaseChoiceId,
} from '../../../common/helpers/nanoid.utils';
import { BasePropertyRepo } from '../repos/base-property.repo';
import { BaseAccessService } from './base-access.service';
import { BaseHooksService } from './base-hooks.service';
import { BaseRealtimeService } from '../../../ws/base-realtime.service';
import { propertyToDto } from '../base.mappers';
import { needsCellRewrite, SYSTEM_PROPERTY_TYPES } from '../base.constants';
import {
  defaultStatusChoices,
} from '../base.constants';
import {
  BasePropertyType,
  IBaseProperty,
  IBaseTypeOptions,
  UpdatePropertyRes,
} from '../base.types';
import { Page } from '@docmost/db/types/entity.types';

function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string })?.code === '23505';
}

/** Seed default type_options for choice types when the caller omitted them. */
function seedTypeOptions(
  type: BasePropertyType,
  provided?: IBaseTypeOptions | null,
): IBaseTypeOptions | null {
  if (provided) return provided;
  if (type === 'status') {
    return defaultStatusChoices(generateBaseChoiceId);
  }
  if (type === 'select' || type === 'multiSelect') {
    return { choices: [], choiceOrder: [] };
  }
  return null;
}

@Injectable()
export class BasePropertyService {
  constructor(
    private readonly propertyRepo: BasePropertyRepo,
    private readonly accessService: BaseAccessService,
    private readonly hooks: BaseHooksService,
    private readonly realtime: BaseRealtimeService,
    @InjectQueue(QueueName.BASE_QUEUE) private readonly baseQueue: Queue,
  ) {}

  async create(
    page: Page,
    input: {
      name: string;
      type: BasePropertyType;
      typeOptions?: IBaseTypeOptions | null;
      requestId?: string;
    },
  ): Promise<IBaseProperty> {
    const name = input.name?.trim();
    if (!name) throw new BadRequestException('Property name is required');

    const last = await this.propertyRepo.lastPosition(page.id);
    const position = generateJitteredKeyBetween(last, null);

    try {
      const created = await this.propertyRepo.insert({
        id: generateBasePropertyId(),
        pageId: page.id,
        name,
        type: input.type,
        position,
        typeOptions: seedTypeOptions(input.type, input.typeOptions),
        isPrimary: false,
        workspaceId: page.workspaceId,
      });
      const schemaVersion = await this.accessService.bumpSchemaVersion(page.id);
      this.hooks.onSchemaChanged({ pageId: page.id, propertyId: created.id });
      const dto = propertyToDto(created);
      this.realtime.emitPropertyCreated(page.id, dto, input.requestId);
      this.realtime.emitSchemaBumped(page.id, schemaVersion);
      return dto;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new BadRequestException(
          `A property named "${name}" already exists in this base`,
        );
      }
      throw err;
    }
  }

  async update(
    page: Page,
    input: {
      propertyId: string;
      name?: string;
      type?: BasePropertyType;
      typeOptions?: IBaseTypeOptions | null;
      requestId?: string;
    },
  ): Promise<UpdatePropertyRes> {
    const existing = await this.propertyRepo.findById(page.id, input.propertyId);
    if (!existing) throw new NotFoundException('Property not found');

    const currentType = existing.type as BasePropertyType;
    const nextType = input.type;
    const name = input.name?.trim();
    if (input.name !== undefined && !name) {
      throw new BadRequestException('Property name cannot be empty');
    }

    const typeChanging = !!nextType && nextType !== currentType;
    const rewrite = typeChanging && needsCellRewrite(currentType, nextType!);

    try {
      if (rewrite) {
        // Stage a pending type-conversion. The live `type` stays put so cells
        // keep rendering until Unit H's background rewrite commits. We return a
        // jobId (the pending token). Unit H owns the actual cell rewrite — see
        // GAP below; we do NOT rewrite cells here, so we do not flip `type`.
        const token = uuidv4();
        const updated = await this.propertyRepo.update(page.id, existing.id, {
          name: name,
          pendingType: nextType!,
          pendingTypeOptions: input.typeOptions ?? {},
          pendingToken: token,
          bumpSchema: true,
        });
        const schemaVersion = await this.accessService.bumpSchemaVersion(
          page.id,
        );
        this.hooks.onSchemaChanged({
          pageId: page.id,
          propertyId: existing.id,
        });
        const dto = propertyToDto(updated);
        this.realtime.emitPropertyUpdated(page.id, dto, input.requestId);
        this.realtime.emitSchemaBumped(page.id, schemaVersion);
        // Unit H: enqueue the bounded cell-rewrite job keyed by `token`. The
        // property advertises pendingType until BaseConversionService rewrites
        // every row's cell and commits the new type (clearing pending_* and
        // bumping the schema version, which the client listens for). jobId is
        // the token the client shows a "converting" state against.
        const convertJob: IBasePropertyConvertJob = {
          pageId: page.id,
          propertyId: existing.id,
          pendingToken: token,
          workspaceId: page.workspaceId,
          fromType: currentType,
          toType: nextType!,
          pendingTypeOptions: input.typeOptions ?? {},
        };
        await this.baseQueue.add(QueueJob.BASE_PROPERTY_CONVERT, convertJob);
        return { property: dto, jobId: token };
      }

      // Same-storage-class type change (e.g. text<->url) or metadata-only
      // change: apply directly, no cell rewrite needed.
      const updated = await this.propertyRepo.update(page.id, existing.id, {
        name,
        type: typeChanging ? nextType : undefined,
        typeOptions:
          input.typeOptions !== undefined ? input.typeOptions : undefined,
        bumpSchema: typeChanging,
      });
      const dto = propertyToDto(updated);
      if (typeChanging) {
        const schemaVersion = await this.accessService.bumpSchemaVersion(
          page.id,
        );
        this.hooks.onSchemaChanged({
          pageId: page.id,
          propertyId: existing.id,
        });
        this.realtime.emitPropertyUpdated(page.id, dto, input.requestId);
        this.realtime.emitSchemaBumped(page.id, schemaVersion);
      } else {
        this.realtime.emitPropertyUpdated(page.id, dto, input.requestId);
      }
      return { property: dto, jobId: null };
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new BadRequestException(
          `A property named "${name}" already exists in this base`,
        );
      }
      throw err;
    }
  }

  async delete(
    page: Page,
    propertyId: string,
    requestId?: string,
  ): Promise<void> {
    const existing = await this.propertyRepo.findById(page.id, propertyId);
    if (!existing) throw new NotFoundException('Property not found');
    if (existing.isPrimary) {
      throw new BadRequestException('The primary property cannot be deleted');
    }
    await this.propertyRepo.softDelete(page.id, propertyId);
    const schemaVersion = await this.accessService.bumpSchemaVersion(page.id);
    this.hooks.onSchemaChanged({ pageId: page.id, propertyId });
    this.realtime.emitPropertyDeleted(page.id, propertyId, requestId);
    this.realtime.emitSchemaBumped(page.id, schemaVersion);
  }

  async reorder(
    page: Page,
    propertyId: string,
    position: string,
    requestId?: string,
  ): Promise<IBaseProperty> {
    const existing = await this.propertyRepo.findById(page.id, propertyId);
    if (!existing) throw new NotFoundException('Property not found');
    const updated = await this.propertyRepo.reorder(
      page.id,
      propertyId,
      position,
    );
    // Reorder is presentational, not a schema change — no base_schema bump.
    this.realtime.emitPropertyReordered(
      page.id,
      propertyId,
      position,
      requestId,
    );
    return propertyToDto(updated);
  }

  // exposed for other services if needed
  isSystem(type: BasePropertyType): boolean {
    return SYSTEM_PROPERTY_TYPES.has(type);
  }
}
