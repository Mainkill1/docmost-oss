import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateJitteredKeyBetween } from 'fractional-indexing-jittered';
import { BaseViewRepo } from '../repos/base-view.repo';
import { viewToDto } from '../base.mappers';
import { BaseViewType, IBaseView, IBaseViewConfig } from '../base.types';
import { Page, User } from '@docmost/db/types/entity.types';
import { BaseRealtimeService } from '../../../ws/base-realtime.service';

const VALID_VIEW_TYPES: ReadonlySet<BaseViewType> = new Set<BaseViewType>([
  'table',
  'kanban',
  'calendar',
]);

@Injectable()
export class BaseViewService {
  constructor(
    private readonly viewRepo: BaseViewRepo,
    private readonly realtime: BaseRealtimeService,
  ) {}

  async list(page: Page): Promise<IBaseView[]> {
    const views = await this.viewRepo.listByPage(page.id);
    return views.map(viewToDto);
  }

  async create(
    page: Page,
    user: User,
    input: { name: string; type?: BaseViewType; config?: IBaseViewConfig },
  ): Promise<IBaseView> {
    const name = input.name?.trim();
    if (!name) throw new BadRequestException('View name is required');
    const type = input.type ?? 'table';
    if (!VALID_VIEW_TYPES.has(type)) {
      throw new BadRequestException(`Unknown view type "${type}"`);
    }
    const last = await this.viewRepo.lastPosition(page.id);
    const position = generateJitteredKeyBetween(last, null);

    const view = await this.viewRepo.insert({
      pageId: page.id,
      name,
      type,
      position,
      config: input.config ?? {},
      creatorId: user.id,
      workspaceId: page.workspaceId,
    });
    const dto = viewToDto(view);
    this.realtime.emitViewCreated(page.id, dto);
    return dto;
  }

  async update(
    page: Page,
    input: {
      viewId: string;
      name?: string;
      type?: BaseViewType;
      config?: Partial<IBaseViewConfig>;
      position?: string;
    },
  ): Promise<IBaseView> {
    const existing = await this.viewRepo.findById(page.id, input.viewId);
    if (!existing) throw new NotFoundException('View not found');

    if (input.type !== undefined && !VALID_VIEW_TYPES.has(input.type)) {
      throw new BadRequestException(`Unknown view type "${input.type}"`);
    }

    // config is a SHALLOW patch merged over the stored config.
    let mergedConfig: IBaseViewConfig | undefined;
    if (input.config !== undefined) {
      const current = (existing.config as IBaseViewConfig) ?? {};
      mergedConfig = { ...current, ...input.config };
    }

    const view = await this.viewRepo.update(page.id, input.viewId, {
      name: input.name?.trim(),
      type: input.type,
      position: input.position,
      config: mergedConfig,
    });
    const dto = viewToDto(view);
    this.realtime.emitViewUpdated(page.id, dto);
    return dto;
  }

  async delete(page: Page, viewId: string): Promise<void> {
    const existing = await this.viewRepo.findById(page.id, viewId);
    if (!existing) throw new NotFoundException('View not found');
    const count = await this.viewRepo.countByPage(page.id);
    if (count <= 1) {
      throw new BadRequestException('A base must have at least one view');
    }
    await this.viewRepo.delete(page.id, viewId);
    this.realtime.emitViewDeleted(page.id, viewId);
  }
}
