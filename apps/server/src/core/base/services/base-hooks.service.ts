import { Injectable, Logger } from '@nestjs/common';

/**
 * Cross-unit hook surface. Unit A calls these on the relevant mutations; the
 * implementations here are deliberate no-ops that Unit C (formula recompute)
 * and Unit I (realtime fan-out) will fill in.
 *
 * IMPORTANT (Unit C): `onCellsChanged` / `onSchemaChanged` are where the formula
 * dependency-graph recompute is triggered. Today they only log at debug level.
 * The services already bump `pages.base_schema_version` on structural changes
 * (see BaseService.bumpSchemaVersion) so the client's cache-invalidation signal
 * is correct even before recompute lands.
 */
@Injectable()
export class BaseHooksService {
  private readonly logger = new Logger(BaseHooksService.name);

  /** Called after row cell values change (create/update/delete rows). */
  onCellsChanged(input: {
    pageId: string;
    rowIds: string[];
    changedPropertyIds?: string[];
  }): void {
    // Unit C: enqueue bounded formula recompute for affected rows/props.
    this.logger.debug(
      `onCellsChanged base=${input.pageId} rows=${input.rowIds.length} (no-op until Unit C)`,
    );
  }

  /** Called after the property schema changes (add/remove/type-change). */
  onSchemaChanged(input: { pageId: string; propertyId?: string }): void {
    // Unit C: recompute formulas whose dependencies/type map changed.
    this.logger.debug(
      `onSchemaChanged base=${input.pageId} prop=${input.propertyId ?? '-'} (no-op until Unit C)`,
    );
  }
}
