import { Injectable, Logger } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { EventName } from '../../../common/events/event.contants';
import { IBasePropertyConvertJob } from '../../../integrations/queue/constants/queue.interface';
import { BasePropertyRepo } from '../repos/base-property.repo';
import { BaseAccessService } from '../services/base-access.service';
import { BaseCellValue, BasePropertyType, IBaseTypeOptions } from '../base.types';
import { RECOMPUTE_ROW_BATCH } from '../recompute/base-recompute.constants';
import { ConvertCtx, coerceCell } from './base-conversion.matrix';

/**
 * Work Unit H — property type-conversion cell rewrite.
 *
 * Unit A stages a type change: it copies the requested `type`/`type_options`
 * into the property's `pending_type`/`pending_type_options` and stamps a
 * `pending_token`, leaving the LIVE `type` on the old kind so cells keep
 * rendering. It returns that token as the `jobId` and enqueues a
 * {@link IBasePropertyConvertJob}. This service drains that job:
 *
 *  1. Guard: reload the property; if its `pending_token` no longer equals the
 *     job's token the stage was superseded (or already committed) — ABORT.
 *  2. Rewrite: stream every row through a `(position,id)` keyset cursor in
 *     bounded batches, coercing just this property's cell `fromType -> toType`
 *     via {@link coerceCell}, and writing a targeted `jsonb_set_many` patch (a
 *     null value deletes the key — an unconvertible cell clears rather than
 *     throwing). The token is re-checked each batch so a superseding re-stage
 *     aborts mid-run. The table is never materialized; one batch of single-cell
 *     values is resident at a time.
 *  3. Commit: atomically (guarded by the token) flip `type = pending_type`,
 *     `type_options = pending_type_options`, clear the pending_* staging, and
 *     bump the property's schema_version.
 *  4. Signal: bump `pages.base_schema_version` and emit a decoupled
 *     `BASE_SCHEMA_BUMPED` EventEmitter2 event. The ws realtime service bridges
 *     it to the base room as `base:schema:bumped`, so clients drop the
 *     "converting" state and refetch. No ws coupling lives here (mirrors how
 *     Unit C emits its recompute events).
 *
 * Idempotent + abortable: the token guard makes redelivery a no-op after a
 * commit, and `coerceCell` is stable on already-converted values, so a crash
 * between rewrite and commit re-runs cleanly.
 */
@Injectable()
export class BaseConversionService {
  private readonly logger = new Logger(BaseConversionService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly propertyRepo: BasePropertyRepo,
    private readonly accessService: BaseAccessService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async run(job: IBasePropertyConvertJob): Promise<void> {
    const { pageId, propertyId, pendingToken, workspaceId } = job;

    const property = await this.propertyRepo.findById(pageId, propertyId);
    if (!property) return; // property deleted mid-flight — nothing to convert
    if (property.pendingToken !== pendingToken) {
      // A newer re-stage (or a completed commit) owns the property now.
      return;
    }

    const ctx: ConvertCtx = {
      fromType: job.fromType as BasePropertyType,
      toType: job.toType as BasePropertyType,
      // Live type_options are still the OLD kind's (only pending_* was staged).
      sourceOptions: (property.typeOptions as IBaseTypeOptions | null) ?? null,
      targetOptions:
        (job.pendingTypeOptions as IBaseTypeOptions | null) ??
        (property.pendingTypeOptions as IBaseTypeOptions | null) ??
        null,
    };

    const aborted = await this.rewriteCells(pageId, propertyId, pendingToken, ctx);
    if (aborted) {
      this.logger.debug(
        `Conversion superseded during rewrite; aborting base=${pageId} prop=${propertyId}`,
      );
      return;
    }

    // Atomic, token-guarded commit. Undefined means the token moved between the
    // rewrite and the commit — a concurrent re-stage won; drop this run.
    const committed = await this.propertyRepo.commitConversion(
      pageId,
      propertyId,
      pendingToken,
      { type: ctx.toType, typeOptions: ctx.targetOptions },
    );
    if (!committed) return;

    const schemaVersion = await this.accessService.bumpSchemaVersion(pageId);

    // Decoupled completion signal. The ws BaseRealtimeService @OnEvent-bridges
    // this to the base room as `base:schema:bumped`; clients drop the
    // "converting" state and refetch rows for the now-committed type.
    this.eventEmitter.emit(EventName.BASE_SCHEMA_BUMPED, {
      pageId,
      workspaceId,
      propertyId,
      schemaVersion,
    });
  }

  // ---------------------------------------------------------------------------
  // Row iteration — bounded keyset batches, one cell coerced at a time.
  // ---------------------------------------------------------------------------

  /**
   * Rewrite the target property's cell across every row. Only the single cell
   * (`cells -> propertyId`) is selected per row, so a batch stays tiny
   * regardless of how wide the rows are. Returns true if the conversion was
   * superseded (token no longer matches) and the caller must abort.
   */
  private async rewriteCells(
    pageId: string,
    propertyId: string,
    token: string,
    ctx: ConvertCtx,
  ): Promise<boolean> {
    let cursor: { position: string; id: string } | null = null;

    for (;;) {
      // Abort promptly if a newer re-stage superseded us between batches.
      if (!(await this.tokenStillMatches(pageId, propertyId, token))) {
        return true;
      }

      let q = this.db
        .selectFrom('baseRows')
        .select(['id', 'position'])
        .select(sql`"cells" -> ${propertyId}`.as('cell'))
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
        .execute()) as Array<{ id: string; position: string; cell: unknown }>;

      if (batch.length === 0) break;

      for (const row of batch) {
        const current = row.cell ?? null;
        const next = coerceCell(current, ctx);
        if (this.cellChanged(current as BaseCellValue | null, next)) {
          await this.writeCell(pageId, row.id, propertyId, next);
        }
      }

      if (batch.length < RECOMPUTE_ROW_BATCH) break;
      const last = batch[batch.length - 1];
      cursor = { position: last.position, id: last.id };
    }
    return false;
  }

  /** Cheap staging-token re-check used to make the rewrite abortable. */
  private async tokenStillMatches(
    pageId: string,
    propertyId: string,
    token: string,
  ): Promise<boolean> {
    const row = await this.db
      .selectFrom('baseProperties')
      .select('pendingToken')
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    return row?.pendingToken === token;
  }

  /**
   * Targeted single-cell write. `jsonb_set_many` applies the patch; a null value
   * DELETES the key (an unconvertible/cleared cell stores as absence).
   * Deliberately does NOT stamp updated_at / last_updated_by: a type conversion
   * is a derived rewrite, not a user edit, and must not corrupt the
   * lastEditedAt / lastEditedBy system properties or the updated_at sort key.
   */
  private async writeCell(
    pageId: string,
    rowId: string,
    propertyId: string,
    value: BaseCellValue | null,
  ): Promise<void> {
    const patch = { [propertyId]: value };
    await this.db
      .updateTable('baseRows')
      .set({
        cells: sql`jsonb_set_many("cells", ${JSON.stringify(patch)}::text::jsonb)`,
      } as any)
      .where('pageId', '=', pageId)
      .where('id', '=', rowId)
      .where('deletedAt', 'is', null)
      .execute();
  }

  private cellChanged(
    current: BaseCellValue | null,
    next: BaseCellValue | null,
  ): boolean {
    if (next === null) return current !== undefined && current !== null;
    if (current === undefined || current === null) return true;
    return JSON.stringify(current) !== JSON.stringify(next);
  }
}
