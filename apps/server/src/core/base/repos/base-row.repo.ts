import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { dbOrTx } from '@docmost/db/utils';
import { BaseProperty, BaseRow } from '@docmost/db/types/entity.types';
import {
  BaseCellValue,
  FilterNode,
  IBaseSort,
} from '../base.types';
import { compileFilter } from '../filter/filter-compiler';
import {
  buildSortSpec,
  keysetAfter,
  normalizeCursorValue,
} from '../filter/keyset';
import { RowCursor, decodeCursor, encodeCursor } from '../base.mappers';

const ROW_FIELDS = [
  'id',
  'pageId',
  'cells',
  'position',
  'creatorId',
  'lastUpdatedById',
  'workspaceId',
  'createdAt',
  'updatedAt',
  'deletedAt',
] as const;

export interface RowPage {
  rows: BaseRow[];
  hasMore: boolean;
  nextCursor: string | null;
}

@Injectable()
export class BaseRowRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  /**
   * Keyset-paginated, filtered, sorted page of rows. One indexed query returns
   * one page; the whole base is never materialized. Sort-key values are selected
   * as computed columns so the next-page cursor uses the exact values Postgres
   * ordered by (no JS/SQL coercion drift).
   */
  async listRows(
    pageId: string,
    opts: {
      filter?: FilterNode;
      sorts?: IBaseSort[];
      cursor?: string;
      limit: number;
    },
    propertyById: Map<string, BaseProperty>,
    trx?: KyselyTransaction,
  ): Promise<RowPage> {
    const now = new Date();
    const fields = buildSortSpec(opts.sorts, propertyById);
    const filterExpr = compileFilter(opts.filter, propertyById, now);
    const cursor = opts.cursor ? decodeCursor(opts.cursor) : null;

    let q = dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .select([...ROW_FIELDS])
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null);

    // Computed sort-key columns (skip 'position' — already selected).
    for (const f of fields) {
      if (f.alias !== 'position') {
        q = q.select(f.expr.as(f.alias) as any);
      }
    }

    if (filterExpr) q = q.where(filterExpr as any);
    if (cursor && cursor.v.length === fields.length) {
      q = q.where(keysetAfter(fields, cursor.v, cursor.id) as any);
    }

    for (const f of fields) {
      q = q.orderBy(f.expr as any, f.dir);
    }
    q = q.orderBy('id', 'asc');

    // Bound the keyset page (page-size cap, not OFFSET pagination).
    const raw = (await q.limit(opts.limit + 1).execute()) as any[];

    const hasMore = raw.length > opts.limit;
    const pageRows = hasMore ? raw.slice(0, opts.limit) : raw;

    let nextCursor: string | null = null;
    if (hasMore && pageRows.length) {
      const last = pageRows[pageRows.length - 1];
      const v = fields.map((f) =>
        f.alias === 'position'
          ? (last.position as string)
          : normalizeCursorValue(last[f.alias]),
      );
      const c: RowCursor = { v, id: last.id };
      nextCursor = encodeCursor(c);
    }

    return {
      rows: pageRows.map(stripSortAliases) as BaseRow[],
      hasMore,
      nextCursor,
    };
  }

  async findById(
    pageId: string,
    rowId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseRow | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .select([...ROW_FIELDS])
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
  }

  async lastPosition(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<string | null> {
    const row = await dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .select('position')
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .orderBy('position', (ob) => ob.collate('C').desc())
      .limit(1)
      .executeTakeFirst();
    return row?.position ?? null;
  }

  async positionOf(
    pageId: string,
    rowId: string,
    trx?: KyselyTransaction,
  ): Promise<string | null> {
    const row = await dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .select('position')
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    return row?.position ?? null;
  }

  /** Smallest alive position strictly greater than `position` (collate "C"). */
  async nextPositionAfter(
    pageId: string,
    position: string,
    trx?: KyselyTransaction,
  ): Promise<string | null> {
    const row = await dbOrTx(this.db, trx)
      .selectFrom('baseRows')
      .select('position')
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .where(sql`"position" collate "C"` as any, '>', position)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .limit(1)
      .executeTakeFirst();
    return row?.position ?? null;
  }

  async insert(
    values: {
      pageId: string;
      cells: Record<string, BaseCellValue>;
      position: string;
      creatorId: string;
      lastUpdatedById: string;
      workspaceId: string;
    },
    trx?: KyselyTransaction,
  ): Promise<BaseRow> {
    return dbOrTx(this.db, trx)
      .insertInto('baseRows')
      .values({
        pageId: values.pageId,
        cells: sql`${JSON.stringify(values.cells ?? {})}::text::jsonb` as any,
        position: values.position,
        creatorId: values.creatorId,
        lastUpdatedById: values.lastUpdatedById,
        workspaceId: values.workspaceId,
      })
      .returning([...ROW_FIELDS])
      .executeTakeFirstOrThrow();
  }

  /**
   * PATCH the cells via `jsonb_set_many` (a null patch value deletes the key),
   * optionally repositioning, stamping last_updated_by / updated_at.
   */
  async updateRow(
    pageId: string,
    rowId: string,
    patch: {
      cells?: Record<string, BaseCellValue>;
      position?: string;
      lastUpdatedById: string;
    },
    trx?: KyselyTransaction,
  ): Promise<BaseRow> {
    const set: Record<string, unknown> = {
      lastUpdatedById: patch.lastUpdatedById,
      updatedAt: new Date(),
    };
    if (patch.cells !== undefined) {
      set.cells = sql`jsonb_set_many("cells", ${JSON.stringify(patch.cells)}::text::jsonb)`;
    }
    if (patch.position !== undefined) set.position = patch.position;

    return dbOrTx(this.db, trx)
      .updateTable('baseRows')
      .set(set as any)
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .returning([...ROW_FIELDS])
      .executeTakeFirstOrThrow();
  }

  async reorder(
    pageId: string,
    rowId: string,
    position: string,
    lastUpdatedById: string,
    trx?: KyselyTransaction,
  ): Promise<BaseRow> {
    return dbOrTx(this.db, trx)
      .updateTable('baseRows')
      .set({ position, lastUpdatedById, updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .returning([...ROW_FIELDS])
      .executeTakeFirstOrThrow();
  }

  async softDelete(
    pageId: string,
    rowIds: string[],
    trx?: KyselyTransaction,
  ): Promise<number> {
    if (rowIds.length === 0) return 0;
    const res = await dbOrTx(this.db, trx)
      .updateTable('baseRows')
      .set({ deletedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', 'in', rowIds)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    return Number(res?.numUpdatedRows ?? 0);
  }
}

function stripSortAliases(raw: any): BaseRow {
  const {
    id,
    pageId,
    cells,
    position,
    creatorId,
    lastUpdatedById,
    workspaceId,
    createdAt,
    updatedAt,
    deletedAt,
  } = raw;
  return {
    id,
    pageId,
    cells,
    position,
    creatorId,
    lastUpdatedById,
    workspaceId,
    createdAt,
    updatedAt,
    deletedAt,
  } as BaseRow;
}
