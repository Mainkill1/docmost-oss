import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateJitteredKeyBetween } from 'fractional-indexing-jittered';
import { v4 as uuidv4 } from 'uuid';
import {
  generateBasePropertyId,
  generateBaseChoiceId,
} from '../../../common/helpers/nanoid.utils';
import { BasePropertyRepo } from '../repos/base-property.repo';
import { BaseAccessService } from './base-access.service';
import { BaseHooksService } from './base-hooks.service';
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
  ) {}

  async create(
    page: Page,
    input: {
      name: string;
      type: BasePropertyType;
      typeOptions?: IBaseTypeOptions | null;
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
      await this.accessService.bumpSchemaVersion(page.id);
      this.hooks.onSchemaChanged({ pageId: page.id, propertyId: created.id });
      return propertyToDto(created);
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
        await this.accessService.bumpSchemaVersion(page.id);
        this.hooks.onSchemaChanged({
          pageId: page.id,
          propertyId: existing.id,
        });
        // GAP (Unit H): enqueue the cell-rewrite job keyed by `token`. Until
        // that lands, the property advertises pendingType and the conversion is
        // staged-but-not-applied. jobId is the token the client polls on.
        return { property: propertyToDto(updated), jobId: token };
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
      if (typeChanging) {
        await this.accessService.bumpSchemaVersion(page.id);
        this.hooks.onSchemaChanged({
          pageId: page.id,
          propertyId: existing.id,
        });
      }
      return { property: propertyToDto(updated), jobId: null };
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new BadRequestException(
          `A property named "${name}" already exists in this base`,
        );
      }
      throw err;
    }
  }

  async delete(page: Page, propertyId: string): Promise<void> {
    const existing = await this.propertyRepo.findById(page.id, propertyId);
    if (!existing) throw new NotFoundException('Property not found');
    if (existing.isPrimary) {
      throw new BadRequestException('The primary property cannot be deleted');
    }
    await this.propertyRepo.softDelete(page.id, propertyId);
    await this.accessService.bumpSchemaVersion(page.id);
    this.hooks.onSchemaChanged({ pageId: page.id, propertyId });
  }

  async reorder(
    page: Page,
    propertyId: string,
    position: string,
  ): Promise<IBaseProperty> {
    const existing = await this.propertyRepo.findById(page.id, propertyId);
    if (!existing) throw new NotFoundException('Property not found');
    const updated = await this.propertyRepo.reorder(
      page.id,
      propertyId,
      position,
    );
    // Reorder is presentational, not a schema change — no base_schema bump.
    return propertyToDto(updated);
  }

  // exposed for other services if needed
  isSystem(type: BasePropertyType): boolean {
    return SYSTEM_PROPERTY_TYPES.has(type);
  }
}
