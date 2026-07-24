import { Injectable, Logger } from '@nestjs/common';
import { BaseRecomputeService } from '../recompute/base-recompute.service';

/**
 * Cross-unit hook surface. Unit A calls these on the relevant mutations. Unit C
 * (formula recompute) is now wired in; Unit I (realtime fan-out) will fill in
 * its own emission separately.
 *
 * `onCellsChanged` / `onSchemaChanged` enqueue a bounded formula recompute via
 * {@link BaseRecomputeService}. They are called on the mutating request path, so
 * they must stay cheap and non-blocking: the enqueue side no-ops fast for
 * formula-less bases, and any failure is swallowed (logged) so a recompute
 * hiccup never fails the user's write. The services also bump
 * `pages.base_schema_version` on structural changes independently.
 */
@Injectable()
export class BaseHooksService {
  private readonly logger = new Logger(BaseHooksService.name);

  constructor(private readonly recompute: BaseRecomputeService) {}

  /** Called after row cell values change (create/update/delete rows). */
  onCellsChanged(input: {
    pageId: string;
    rowIds: string[];
    changedPropertyIds?: string[];
  }): void {
    void this.recompute
      .enqueueForCells({
        pageId: input.pageId,
        rowIds: input.rowIds,
        changedPropertyIds: input.changedPropertyIds,
        reason: 'manual',
      })
      .catch((err) =>
        this.logger.error(
          `onCellsChanged recompute enqueue failed base=${input.pageId}: ${err?.message ?? err}`,
        ),
      );
  }

  /** Called after the property schema changes (add/remove/type-change). */
  onSchemaChanged(input: { pageId: string; propertyId?: string }): void {
    void this.recompute
      .enqueueForSchema({
        pageId: input.pageId,
        propertyId: input.propertyId,
        reason: 'formula_edited',
      })
      .catch((err) =>
        this.logger.error(
          `onSchemaChanged recompute enqueue failed base=${input.pageId}: ${err?.message ?? err}`,
        ),
      );
  }
}
