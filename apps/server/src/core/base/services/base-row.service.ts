import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateJitteredKeyBetween } from 'fractional-indexing-jittered';
import { BaseRowRepo } from '../repos/base-row.repo';
import { BasePropertyRepo } from '../repos/base-property.repo';
import { ReferencesResolver } from '../references/references.resolver';
import { BaseHooksService } from './base-hooks.service';
import { BaseRealtimeService } from '../../../ws/base-realtime.service';
import { rowToDto } from '../base.mappers';
import {
  DEFAULT_ROW_LIMIT,
  MAX_ROW_LIMIT,
  SYSTEM_PROPERTY_TYPES,
} from '../base.constants';
import {
  BaseCellValue,
  BasePropertyType,
  FilterNode,
  IBaseRow,
  IBaseSort,
  IBaseTypeOptions,
  ListRowsRes,
} from '../base.types';
import { BaseProperty, Page, User } from '@docmost/db/types/entity.types';

@Injectable()
export class BaseRowService {
  constructor(
    private readonly rowRepo: BaseRowRepo,
    private readonly propertyRepo: BasePropertyRepo,
    private readonly referencesResolver: ReferencesResolver,
    private readonly hooks: BaseHooksService,
    private readonly realtime: BaseRealtimeService,
  ) {}

  private clampLimit(limit?: number): number {
    if (!limit || limit <= 0) return DEFAULT_ROW_LIMIT;
    return Math.min(limit, MAX_ROW_LIMIT);
  }

  private propertyMap(properties: BaseProperty[]): Map<string, BaseProperty> {
    return new Map(properties.map((p) => [p.id, p]));
  }

  async list(
    page: Page,
    input: {
      filter?: FilterNode;
      sorts?: IBaseSort[];
      cursor?: string;
      limit?: number;
    },
  ): Promise<ListRowsRes> {
    const properties = await this.propertyRepo.listByPage(page.id);
    const propertyById = this.propertyMap(properties);

    const result = await this.rowRepo.listRows(
      page.id,
      {
        filter: input.filter,
        sorts: input.sorts,
        cursor: input.cursor,
        limit: this.clampLimit(input.limit),
      },
      propertyById,
    );

    const references = await this.referencesResolver.resolve(
      result.rows,
      properties,
      page.workspaceId,
    );

    return {
      items: result.rows.map(rowToDto),
      hasMore: result.hasMore,
      nextCursor: result.nextCursor,
      references,
    };
  }

  async info(page: Page, rowId: string): Promise<IBaseRow> {
    const row = await this.rowRepo.findById(page.id, rowId);
    if (!row) throw new NotFoundException('Row not found');
    return rowToDto(row);
  }

  private applyDefaults(
    properties: BaseProperty[],
    cells: Record<string, BaseCellValue>,
  ): Record<string, BaseCellValue> {
    const out: Record<string, BaseCellValue> = { ...(cells ?? {}) };
    for (const p of properties) {
      if (SYSTEM_PROPERTY_TYPES.has(p.type as BasePropertyType)) continue;
      if (out[p.id] !== undefined) continue;
      const opts = p.typeOptions as IBaseTypeOptions | null;
      if (opts && opts.defaultValue !== undefined && opts.defaultValue !== null) {
        out[p.id] = opts.defaultValue as BaseCellValue;
      }
    }
    return out;
  }

  private async resolvePosition(
    pageId: string,
    input: { position?: string; afterRowId?: string },
  ): Promise<string> {
    if (input.position) return input.position;
    if (input.afterRowId) {
      const afterPos = await this.rowRepo.positionOf(pageId, input.afterRowId);
      if (afterPos) {
        const nextPos = await this.rowRepo.nextPositionAfter(pageId, afterPos);
        return generateJitteredKeyBetween(afterPos, nextPos);
      }
    }
    const last = await this.rowRepo.lastPosition(pageId);
    return generateJitteredKeyBetween(last, null);
  }

  async create(
    page: Page,
    user: User,
    input: {
      cells?: Record<string, BaseCellValue>;
      afterRowId?: string;
      position?: string;
      requestId?: string;
    },
  ): Promise<IBaseRow> {
    const properties = await this.propertyRepo.listByPage(page.id);
    const cells = this.applyDefaults(properties, input.cells ?? {});
    const position = await this.resolvePosition(page.id, input);

    const row = await this.rowRepo.insert({
      pageId: page.id,
      cells,
      position,
      creatorId: user.id,
      lastUpdatedById: user.id,
      workspaceId: page.workspaceId,
    });

    this.hooks.onCellsChanged({
      pageId: page.id,
      rowIds: [row.id],
      changedPropertyIds: Object.keys(cells),
    });
    const dto = rowToDto(row);
    this.realtime.emitRowCreated(page.id, dto, input.requestId);
    return dto;
  }

  async update(
    page: Page,
    user: User,
    input: {
      rowId: string;
      cells: Record<string, BaseCellValue>;
      position?: string;
      requestId?: string;
    },
  ): Promise<IBaseRow> {
    const existing = await this.rowRepo.findById(page.id, input.rowId);
    if (!existing) throw new NotFoundException('Row not found');

    const row = await this.rowRepo.updateRow(page.id, input.rowId, {
      cells: input.cells,
      position: input.position,
      lastUpdatedById: user.id,
    });

    this.hooks.onCellsChanged({
      pageId: page.id,
      rowIds: [row.id],
      changedPropertyIds: Object.keys(input.cells ?? {}),
    });
    const dto = rowToDto(row);
    this.realtime.emitRowUpdated(page.id, dto, input.requestId);
    return dto;
  }

  async reorder(
    page: Page,
    user: User,
    rowId: string,
    position: string,
    requestId?: string,
  ): Promise<IBaseRow> {
    const existing = await this.rowRepo.findById(page.id, rowId);
    if (!existing) throw new NotFoundException('Row not found');
    const row = await this.rowRepo.reorder(page.id, rowId, position, user.id);
    this.realtime.emitRowReordered(page.id, rowId, position, requestId);
    return rowToDto(row);
  }

  async delete(page: Page, rowId: string, requestId?: string): Promise<void> {
    const deleted = await this.rowRepo.softDelete(page.id, [rowId]);
    if (deleted === 0) throw new NotFoundException('Row not found');
    this.hooks.onCellsChanged({ pageId: page.id, rowIds: [rowId] });
    this.realtime.emitRowDeleted(page.id, rowId, requestId);
  }

  async deleteMany(
    page: Page,
    rowIds: string[],
    requestId?: string,
  ): Promise<{ deleted: number }> {
    if (!rowIds?.length) throw new BadRequestException('rowIds is required');
    const deleted = await this.rowRepo.softDelete(page.id, rowIds);
    this.hooks.onCellsChanged({ pageId: page.id, rowIds });
    this.realtime.emitRowsDeleted(page.id, rowIds, requestId);
    return { deleted };
  }
}
