import { Injectable, Logger } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import {
  BaseFormulaGraph,
  CycleError,
  evaluate,
  isError,
  errDependency,
  type FormulaTypeOptions,
  type CellValue,
  type Row,
} from '@docmost/base-formula/server';
import { QueueJob, QueueName } from '../../../integrations/queue/constants';
import { IBaseFormulaRecomputeJob } from '../../../integrations/queue/constants/queue.interface';
import { EventName } from '../../../common/events/event.contants';
import { BasePropertyRepo } from '../repos/base-property.repo';
import { BaseCellValue, IBaseTypeOptions } from '../base.types';
import {
  GRAPH_CACHE_MAX_BASES,
  RECOMPUTE_EVAL_DEPTH,
  RECOMPUTE_ROW_BATCH,
} from './base-recompute.constants';

/** A base's compiled formula layer, cached against its schema version. */
interface GraphEntry {
  schemaVersion: number;
  workspaceId: string;
  /** null when the stored formula set is circular (see {@link GraphEntry.cycle}). */
  graph: BaseFormulaGraph | null;
  /** formula property id -> its compiled envelope. */
  formulaById: Map<string, FormulaTypeOptions>;
  /** every live property id of the base (for MISSING_PROP detection). */
  knownPropIds: Set<string>;
  /** true when building the graph hit a cycle; cells degrade to DEPENDENCY_ERROR. */
  cycle: boolean;
}

/**
 * A single row's cells as the evaluator sees them, plus a bag of cell patches to
 * write back. `patch` uses null to mean "delete this key" (jsonb_set_many
 * semantics), matching how an empty formula result is stored.
 */
interface RowRecompute {
  changed: boolean;
  patch: Record<string, BaseCellValue | null>;
}

/**
 * Work Unit C — bounded formula recompute.
 *
 * Turns a cell/schema change into a *targeted* recompute of only the formula
 * cells a dependency graph says are affected, run asynchronously on the
 * BASE_QUEUE. Two entry points enqueue work; {@link run} drains it:
 *
 *  - {@link enqueueForCells}   one/few rows changed -> recompute the formulas
 *    that read the changed properties, for exactly those rows.
 *  - {@link enqueueForSchema}  a formula was added/edited/deleted or a dep's
 *    type changed -> recompute that formula (and its dependents) across ALL
 *    rows, drained through a keyset cursor in bounded batches.
 *
 * Recompute never materializes the table: rows stream one batch at a time and
 * each row is evaluated on its own. Formula cells are written with a targeted
 * `jsonb_set_many` UPDATE that deliberately leaves `updated_at` /
 * `last_updated_by` untouched — a derived recompute is not a user edit and must
 * not corrupt the `lastEditedAt` / `lastEditedBy` system properties or the
 * updated-at sort key.
 *
 * WS fan-out is NOT built here (that is Unit I). We emit
 * `BASE_FORMULA_RECOMPUTE_STARTED` / `_COMPLETED` as in-process
 * EventEmitter2 events; Unit I will `@OnEvent` them and relay to the base room
 * as `base:formula:recompute:started|completed`. Using the app-global event bus
 * (not the ws BaseRealtimeBridge) keeps this module free of any ws coupling.
 */
@Injectable()
export class BaseRecomputeService {
  private readonly logger = new Logger(BaseRecomputeService.name);

  /** pageId -> compiled formula layer. Bounded (insertion-order eviction). */
  private readonly graphCache = new Map<string, GraphEntry>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    @InjectQueue(QueueName.BASE_QUEUE) private readonly baseQueue: Queue,
    private readonly propertyRepo: BasePropertyRepo,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------------------
  // Enqueue side (runs on the mutating request path — kept cheap, fire-and-forget)
  // ---------------------------------------------------------------------------

  /**
   * A row's cells changed. Enqueue a recompute of just the formulas that read
   * the changed properties, scoped to the affected rows. No-ops (no enqueue)
   * when the base has no formulas or none read the changed properties — the
   * common case, so this stays nearly free for formula-less bases.
   */
  async enqueueForCells(input: {
    pageId: string;
    rowIds: string[];
    changedPropertyIds?: string[];
    reason?: IBaseFormulaRecomputeJob['reason'];
    actorId?: string | null;
  }): Promise<void> {
    if (!input.rowIds?.length) return;
    // No changed props means a delete — the row is gone, nothing to recompute
    // (formulas read only their own row, so no other row is affected).
    if (!input.changedPropertyIds?.length) return;

    const entry = await this.getGraph(input.pageId);
    if (!entry || entry.formulaById.size === 0) return;

    // Which formulas does this change touch? (transitively, in eval order)
    const affected = entry.cycle
      ? // A circular set still needs its cells marked as errors for these rows.
        [...entry.formulaById.keys()]
      : entry.graph!.affectedFormulas(input.changedPropertyIds);
    if (affected.length === 0) return;

    await this.enqueue({
      pageId: input.pageId,
      workspaceId: entry.workspaceId,
      propertyIds: affected,
      rowIds: input.rowIds,
      reason: input.reason ?? 'manual',
      actorId: input.actorId ?? null,
    });
  }

  /**
   * The schema changed for `propertyId` (a formula was created/edited/deleted,
   * or one of a formula's dependencies changed type/was removed). Invalidate the
   * cached graph, then recompute the affected formulas across ALL rows.
   *
   * A deletion needs no recompute of the deleted formula's own cells (they will
   * be GC'd by Unit H), but dependents that read it must be refreshed — the
   * rebuilt graph no longer lists the deleted id, so `affectedFormulas` picks up
   * exactly those dependents.
   */
  async enqueueForSchema(input: {
    pageId: string;
    propertyId?: string;
    reason?: IBaseFormulaRecomputeJob['reason'];
    actorId?: string | null;
  }): Promise<void> {
    this.invalidate(input.pageId);
    const entry = await this.getGraph(input.pageId);
    if (!entry || entry.formulaById.size === 0) return;

    let targets: string[];
    if (entry.cycle) {
      targets = [...entry.formulaById.keys()];
    } else if (input.propertyId) {
      // The changed property itself (if it is a formula) plus every formula that
      // transitively reads it, in eval order.
      const seed = new Set<string>();
      if (entry.formulaById.has(input.propertyId)) seed.add(input.propertyId);
      for (const f of entry.graph!.affectedFormulas([input.propertyId])) {
        seed.add(f);
      }
      targets = entry.graph!.evalOrder().filter((id) => seed.has(id));
    } else {
      // Unknown property — safest correct fallback is the whole formula layer.
      targets = entry.graph!.evalOrder();
    }
    if (targets.length === 0) return;

    await this.enqueue({
      pageId: input.pageId,
      workspaceId: entry.workspaceId,
      propertyIds: targets,
      // no rowIds -> recompute across all rows (keyset-batched)
      reason: input.reason ?? 'formula_edited',
      actorId: input.actorId ?? null,
    });
  }

  private async enqueue(job: IBaseFormulaRecomputeJob): Promise<void> {
    await this.baseQueue.add(QueueJob.BASE_FORMULA_RECOMPUTE, job);
  }

  /** Drop a base's cached graph (called on any schema change). */
  invalidate(pageId: string): void {
    this.graphCache.delete(pageId);
  }

  // ---------------------------------------------------------------------------
  // Worker side (runs on the BASE_QUEUE via BaseRecomputeProcessor)
  // ---------------------------------------------------------------------------

  /**
   * Execute a recompute job. Emits started/completed events around a targeted
   * recompute of `job.propertyIds` (expanded to their dependents, ordered) over
   * either the job's `rowIds` or, absent those, every row of the base.
   */
  async run(job: IBaseFormulaRecomputeJob): Promise<void> {
    const { pageId, workspaceId, propertyIds, reason } = job;

    this.eventEmitter.emit(EventName.BASE_FORMULA_RECOMPUTE_STARTED, {
      pageId,
      workspaceId,
      propertyIds,
      reason,
    });

    let rowsUpdated = 0;
    try {
      const entry = await this.getGraph(pageId);
      if (!entry) return;

      // Formula ids still present as formulas, expanded to include any dependents
      // and ordered so a dependency is always recomputed before its readers.
      const order = this.resolveRecomputeOrder(entry, propertyIds);
      if (order.length === 0) return;

      const now = new Date();
      const evalOne = (cells: Record<string, BaseCellValue>): RowRecompute =>
        entry.cycle
          ? this.errorCells(order, cells)
          : this.recomputeRow(entry, order, cells, now);

      if (job.rowIds?.length) {
        rowsUpdated = await this.recomputeRows(pageId, job.rowIds, evalOne);
      } else {
        rowsUpdated = await this.recomputeAllRows(pageId, evalOne);
      }
    } finally {
      this.eventEmitter.emit(EventName.BASE_FORMULA_RECOMPUTE_COMPLETED, {
        pageId,
        workspaceId,
        propertyIds,
        reason,
        rowsUpdated,
      });
    }
  }

  /**
   * Expand the job's target formulas to the full, eval-ordered set that must be
   * recomputed given the *current* graph (defensive: the schema may have moved
   * between enqueue and run). Unknown/deleted ids are dropped.
   */
  private resolveRecomputeOrder(
    entry: GraphEntry,
    propertyIds: string[],
  ): string[] {
    const targets = propertyIds.filter((id) => entry.formulaById.has(id));
    if (targets.length === 0) return [];
    if (entry.cycle || !entry.graph) return targets;

    const set = new Set<string>(targets);
    for (const f of entry.graph.affectedFormulas(targets)) set.add(f);
    return entry.graph.evalOrder().filter((id) => set.has(id));
  }

  // ---------------------------------------------------------------------------
  // Row iteration (bounded — keyset batches, one row evaluated at a time)
  // ---------------------------------------------------------------------------

  /** Recompute an explicit, small set of rows (the cell-change path). */
  private async recomputeRows(
    pageId: string,
    rowIds: string[],
    evalOne: (cells: Record<string, BaseCellValue>) => RowRecompute,
  ): Promise<number> {
    let updated = 0;
    for (const rowId of rowIds) {
      const row = await this.db
        .selectFrom('baseRows')
        .select(['id', 'cells'])
        .where('pageId', '=', pageId)
        .where('id', '=', rowId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      if (!row) continue;
      const result = evalOne((row.cells ?? {}) as Record<string, BaseCellValue>);
      if (result.changed) {
        await this.writePatch(pageId, row.id, result.patch);
        updated++;
      }
    }
    return updated;
  }

  /**
   * Recompute every row of the base, streamed through a `(position, id)` keyset
   * cursor in bounded batches. Only `{id, position, cells}` of one batch is ever
   * resident; the table is never materialized.
   */
  private async recomputeAllRows(
    pageId: string,
    evalOne: (cells: Record<string, BaseCellValue>) => RowRecompute,
  ): Promise<number> {
    let updated = 0;
    let cursor: { position: string; id: string } | null = null;

    for (;;) {
      let q = this.db
        .selectFrom('baseRows')
        .select(['id', 'position', 'cells'])
        .where('pageId', '=', pageId)
        .where('deletedAt', 'is', null);

      if (cursor) {
        const c = cursor;
        q = q.where((eb) =>
          eb.or([
            eb(sql`"position" collate "C"` as any, '>', c.position),
            eb.and([
              eb(sql`"position" collate "C"` as any, '=', c.position),
              eb('id', '>', c.id),
            ]),
          ]),
        );
      }

      const batch = (await q
        .orderBy(sql`"position" collate "C"` as any, 'asc')
        .orderBy('id', 'asc')
        .limit(RECOMPUTE_ROW_BATCH)
        .execute()) as Array<{
        id: string;
        position: string;
        cells: unknown;
      }>;

      if (batch.length === 0) break;

      for (const row of batch) {
        const result = evalOne(
          (row.cells ?? {}) as Record<string, BaseCellValue>,
        );
        if (result.changed) {
          await this.writePatch(pageId, row.id, result.patch);
          updated++;
        }
      }

      if (batch.length < RECOMPUTE_ROW_BATCH) break;
      const last = batch[batch.length - 1];
      cursor = { position: last.position, id: last.id };
    }
    return updated;
  }

  /**
   * Targeted cell write. `jsonb_set_many` applies the patch (a null value
   * DELETES the key — an empty formula result stores as absence). Deliberately
   * does not stamp updated_at/last_updated_by: a recompute is a derived write,
   * not a user edit.
   */
  private async writePatch(
    pageId: string,
    rowId: string,
    patch: Record<string, BaseCellValue | null>,
  ): Promise<void> {
    await this.db
      .updateTable('baseRows')
      .set({
        cells: sql`jsonb_set_many("cells", ${JSON.stringify(patch)}::jsonb)`,
      } as any)
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .execute();
  }

  // ---------------------------------------------------------------------------
  // Per-row evaluation
  // ---------------------------------------------------------------------------

  /**
   * Evaluate the ordered formulas against one row. Each formula's result is fed
   * back into the working row so a dependent formula sees the fresh upstream
   * value. Only cells whose stored value actually changes are patched.
   */
  private recomputeRow(
    entry: GraphEntry,
    order: string[],
    cells: Record<string, BaseCellValue>,
    now: Date,
  ): RowRecompute {
    const evalRow: Row = { ...(cells as Record<string, CellValue>) };
    const patch: Record<string, BaseCellValue | null> = {};
    let changed = false;

    for (const fid of order) {
      const opts = entry.formulaById.get(fid);
      if (!opts) continue;
      const value = evaluate(opts.ast, evalRow, {
        knownPropIds: entry.knownPropIds,
        maxDepth: RECOMPUTE_EVAL_DEPTH,
        now,
      });
      evalRow[fid] = value;

      const stored = this.toStorage(value);
      if (this.cellChanged(cells[fid], stored)) {
        patch[fid] = stored;
        changed = true;
      }
    }
    return { changed, patch };
  }

  /** Cycle fallback: every target formula cell becomes a DEPENDENCY_ERROR. */
  private errorCells(
    order: string[],
    cells: Record<string, BaseCellValue>,
  ): RowRecompute {
    const patch: Record<string, BaseCellValue | null> = {};
    let changed = false;
    const err = errDependency('circular formula reference');
    const stored = this.toStorage(err);
    for (const fid of order) {
      if (this.cellChanged(cells[fid], stored)) {
        patch[fid] = stored;
        changed = true;
      }
    }
    return { changed, patch };
  }

  /** CellValue -> storage form. Error cells persist in-band; null deletes. */
  private toStorage(value: CellValue): BaseCellValue | null {
    if (value === null) return null;
    if (isError(value)) return value as unknown as Record<string, unknown>;
    return value as BaseCellValue;
  }

  private cellChanged(
    current: BaseCellValue | undefined,
    next: BaseCellValue | null,
  ): boolean {
    if (next === null) return current !== undefined && current !== null;
    if (current === undefined || current === null) return true;
    return JSON.stringify(current) !== JSON.stringify(next);
  }

  // ---------------------------------------------------------------------------
  // Graph cache
  // ---------------------------------------------------------------------------

  /**
   * Load (or rebuild) the base's compiled formula layer. Cached against the
   * page's `base_schema_version`; a bump (or an explicit {@link invalidate})
   * forces a rebuild. Returns null only when the page is not a base / has no
   * properties.
   */
  private async getGraph(pageId: string): Promise<GraphEntry | null> {
    const meta = await this.db
      .selectFrom('pages')
      .select(['baseSchemaVersion'])
      .where('id', '=', pageId)
      .executeTakeFirst();
    const schemaVersion = meta?.baseSchemaVersion ?? 0;

    const cached = this.graphCache.get(pageId);
    if (cached && cached.schemaVersion === schemaVersion) return cached;

    const properties = await this.propertyRepo.listByPage(pageId);
    if (properties.length === 0) return null;

    const knownPropIds = new Set<string>();
    const formulaById = new Map<string, FormulaTypeOptions>();
    const workspaceId = properties[0].workspaceId;

    for (const p of properties) {
      knownPropIds.add(p.id);
      if (p.type === 'formula') {
        const formula = (p.typeOptions as IBaseTypeOptions | null)?.formula;
        if (formula) {
          formulaById.set(p.id, formula as unknown as FormulaTypeOptions);
        }
      }
    }

    let graph: BaseFormulaGraph | null = null;
    let cycle = false;
    try {
      graph = BaseFormulaGraph.from(
        [...formulaById.entries()].map(([id, f]) => ({
          id,
          dependencies: f.dependencies ?? [],
        })),
      );
    } catch (err) {
      if (err instanceof CycleError) {
        cycle = true;
        this.logger.warn(
          `Cyclic formula set in base ${pageId}; cells will render as DEPENDENCY_ERROR: ${err.message}`,
        );
      } else {
        throw err;
      }
    }

    const entry: GraphEntry = {
      schemaVersion,
      workspaceId,
      graph,
      formulaById,
      knownPropIds,
      cycle,
    };
    this.cachePut(pageId, entry);
    return entry;
  }

  private cachePut(pageId: string, entry: GraphEntry): void {
    if (
      !this.graphCache.has(pageId) &&
      this.graphCache.size >= GRAPH_CACHE_MAX_BASES
    ) {
      const oldest = this.graphCache.keys().next().value as string | undefined;
      if (oldest !== undefined) this.graphCache.delete(oldest);
    }
    this.graphCache.set(pageId, entry);
  }
}
