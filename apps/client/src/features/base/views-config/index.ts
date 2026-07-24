/**
 * Bases — Views config & drafts (Work Unit G).
 *
 * Public surface consumed by the base-page shell orchestrator (Unit K):
 *  - `BaseToolbar` — Filter / Sort / Column popover controls.
 *  - `ViewDraftBanner` — save/discard banner for a dirty local view draft.
 *
 * The remaining pieces (FilterBuilder, SortConfig, ColumnConfig, useViewDraft)
 * are internal composition units, re-exported for reuse/testing but not part of
 * the shell contract.
 */

export { BaseToolbar } from "./base-toolbar";
export { ViewDraftBanner } from "./view-draft-banner";

// Internal building blocks (reusable / testable).
export { FilterBuilder } from "./filter-builder";
export { SortConfig } from "./sort-config";
export { ColumnConfig } from "./column-config";
export { FilterValueInput } from "./filter-value-input";
export { useViewDraft } from "./use-view-draft";
export type { UseViewDraft } from "./use-view-draft";
