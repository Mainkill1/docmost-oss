/**
 * Bases — frozen wire contract (single source of truth).
 *
 * Clean-room reimplementation of the structured-database ("Bases") feature. This
 * file is the authoritative contract: the server module (Unit A) mirrors these
 * shapes as DTOs, and every client unit (grid/kanban/fields/views) builds against
 * them. Derived from `docs/reimpl/base-spec.md` and the AGPL bases migration.
 *
 * Freeze policy: additive changes only once downstream units are in flight; any
 * breaking change is coordinated across A + dependents.
 */

// ---------------------------------------------------------------------------
// Property (field/column) types
// ---------------------------------------------------------------------------

/** The 17 property types. `formula`, `createdAt`, `lastEditedAt`, `lastEditedBy`
 *  are system (read-only/computed). */
export type BasePropertyType =
  | "text"
  | "longText"
  | "number"
  | "select"
  | "status"
  | "multiSelect"
  | "date"
  | "person"
  | "file"
  | "page"
  | "checkbox"
  | "url"
  | "email"
  | "formula"
  | "createdAt"
  | "lastEditedAt"
  | "lastEditedBy";

export const SYSTEM_PROPERTY_TYPES: ReadonlySet<BasePropertyType> = new Set([
  "formula",
  "createdAt",
  "lastEditedAt",
  "lastEditedBy",
]);

/** A colored choice for select/status/multiSelect. */
export interface IBaseChoice {
  id: string;
  name: string;
  color?: string;
  /** status only: which lane category the choice belongs to. */
  category?: "todo" | "inProgress" | "complete";
}

export type NumberFormat = "plain" | "currency" | "percent" | "progress";
export type TimeFormat = "12h" | "24h";

/** `type_options` JSON — a discriminated-ish union keyed by the owning property's
 *  type. All fields optional; only the relevant subset is populated per type. */
export interface IBaseTypeOptions {
  // text / longText / url / email / checkbox
  richText?: boolean;
  defaultValue?: unknown;
  // number
  format?: NumberFormat;
  separators?: string;
  precision?: number;
  currencyCode?: string;
  currencySymbol?: string;
  // select / status / multiSelect
  choices?: IBaseChoice[];
  choiceOrder?: string[];
  disableColors?: boolean;
  // date
  dateFormat?: string;
  timeFormat?: TimeFormat;
  includeTime?: boolean;
  // person
  allowMultiple?: boolean;
  // formula (compiled) — see FormulaTypeOptions below
  formula?: FormulaTypeOptions;
}

export interface IBaseProperty {
  /** short client-generated id (NOT a uuid); unique within a base. */
  id: string;
  pageId: string;
  name: string;
  type: BasePropertyType;
  /** fractional-index string for ordering. */
  position: string;
  typeOptions?: IBaseTypeOptions | null;
  isPrimary: boolean;
  schemaVersion: number;
  /** set while a type-conversion job rewrites cells (Unit H). */
  pendingType?: BasePropertyType | null;
  pendingTypeOptions?: IBaseTypeOptions | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

/** cell value model. Dates are ISO-8601 UTC strings. Choice cells store choice
 *  id(s); person/page cells store id(s) resolved via `references`. */
export type BaseCellValue =
  | string
  | number
  | boolean
  | null
  | string[]
  | Record<string, unknown>;

export interface IBaseRow {
  id: string; // uuid v7 (time-ordered)
  pageId: string;
  cells: Record<string, BaseCellValue>;
  position: string; // fractional-index
  creatorId?: string | null;
  lastUpdatedById?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Side-table shipped with row lists so the client need not N+1 fetch. */
export interface IBaseReferences {
  users?: Record<string, { name: string; avatarUrl?: string | null }>;
  pages?: Record<
    string,
    { id: string; title: string | null; slugId?: string; icon?: string | null }
  >;
}

// ---------------------------------------------------------------------------
// Views, filters, sorts
// ---------------------------------------------------------------------------

export type BaseViewType = "table" | "kanban" | "calendar"; // calendar: union-only, unbuilt

export type SortDirection = "asc" | "desc";

export interface IBaseSort {
  propertyId: string;
  direction: SortDirection;
}

/** Full filter operator set; each property type advertises a subset. */
export type FilterOperator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "ncontains"
  | "startsWith"
  | "endsWith"
  | "isEmpty"
  | "isNotEmpty"
  | "before"
  | "after"
  | "onOrBefore"
  | "onOrAfter"
  | "any"
  | "none"
  | "all"
  | "isWithin";

export type RelativeDateAnchor =
  | "today"
  | "tomorrow"
  | "yesterday"
  | "oneWeekAgo"
  | "oneWeekFromNow"
  | "oneMonthAgo"
  | "oneMonthFromNow";

export type DateRangeUnit = "week" | "month" | "year";
export type DateRangeDir = "past" | "this" | "next";

/** Date filter value: exact date, relative anchor, or a range window. */
export type DateFilterValue =
  | { mode: "exact"; date: string }
  | { mode: "relative"; anchor: RelativeDateAnchor }
  | { mode: "range"; dir: DateRangeDir; unit: DateRangeUnit };

/** A filter node is either a leaf condition or an and/or group (nested tree). */
export type FilterNode = FilterCondition | FilterGroup;

export interface FilterCondition {
  propertyId: string;
  op: FilterOperator;
  value?: unknown | DateFilterValue;
}

export interface FilterGroup {
  op: "and" | "or";
  children: FilterNode[];
}

export interface IBaseViewConfig {
  sorts?: IBaseSort[];
  filter?: FilterNode;
  visiblePropertyIds?: string[];
  hiddenPropertyIds?: string[];
  propertyWidths?: Record<string, number>;
  propertyOrder?: string[];
  // kanban-only
  groupByPropertyId?: string;
  hiddenChoiceIds?: string[];
  choiceOrder?: string[];
}

export interface IBaseView {
  id: string;
  pageId: string;
  name: string;
  type: BaseViewType;
  position: string;
  config: IBaseViewConfig;
  creatorId?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Base
// ---------------------------------------------------------------------------

export interface IBasePermissions {
  canEdit: boolean;
  hasRestriction: boolean;
}

export interface IBase {
  /** a base IS a page: pageId is the page's id. */
  pageId: string;
  spaceId: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  schemaVersion: number;
  properties: IBaseProperty[];
  views: IBaseView[];
  permissions: IBasePermissions;
}

// ---------------------------------------------------------------------------
// Formula compiled type-options (produced client-side, evaluated server-side)
// ---------------------------------------------------------------------------

export type FormulaResultType =
  | "number"
  | "string"
  | "boolean"
  | "date"
  | "null";

/** Opaque compiled formula AST — shape owned by the base-formula package (Unit B).
 *  The contract only needs the envelope; the AST node union lives in the package. */
export interface FormulaTypeOptions {
  source: string;
  ast: unknown;
  resultType: FormulaResultType;
  dependencies: string[]; // property ids this formula reads
  astVersion: 1;
  formatOptions?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// HTTP request/response DTOs (POST /bases/*; POST used for reads too)
// ---------------------------------------------------------------------------

export interface Paginated<T> {
  items: T[];
  nextCursor?: string | null;
  hasMore: boolean;
}

// Base
export interface ListBasesReq { spaceId: string; cursor?: string; limit?: number; }
export interface CreateBaseReq {
  /** AGPL base-embed calls with parentPageId; a base is created as a child page. */
  parentPageId?: string;
  spaceId?: string;
  name?: string;
  description?: string;
  icon?: string;
  pageId?: string;
  template?: "kanban";
}
export interface BaseInfoReq { pageId: string; }
export interface UpdateBaseReq { pageId: string; name?: string; description?: string; icon?: string; }
export interface DeleteBaseReq { pageId: string; }
export interface ConvertBaseReq { pageId: string; template?: "kanban"; }
export interface ExportCsvReq { pageId: string; }

// Properties
export interface CreatePropertyReq {
  pageId: string;
  name: string;
  type: BasePropertyType;
  typeOptions?: IBaseTypeOptions;
  requestId?: string;
}
export interface UpdatePropertyReq {
  propertyId: string;
  pageId: string;
  name?: string;
  type?: BasePropertyType;
  typeOptions?: IBaseTypeOptions;
  requestId?: string;
}
/** update may spawn a type-conversion job; jobId set when it did. */
export interface UpdatePropertyRes { property: IBaseProperty; jobId: string | null; }
export interface DeletePropertyReq { propertyId: string; pageId: string; requestId?: string; }
export interface ReorderPropertyReq { propertyId: string; pageId: string; position: string; requestId?: string; }

// Rows
export interface ListRowsReq {
  pageId: string;
  cursor?: string;
  limit?: number;
  filter?: FilterNode;
  sorts?: IBaseSort[];
}
export interface ListRowsRes extends Paginated<IBaseRow> { references: IBaseReferences; }
export interface CreateRowReq {
  pageId: string;
  cells?: Record<string, BaseCellValue>;
  afterRowId?: string;
  position?: string;
  requestId?: string;
}
export interface RowInfoReq { rowId: string; pageId: string; }
export interface UpdateRowReq {
  rowId: string;
  pageId: string;
  /** patch: a null value deletes the key (jsonb_set_many semantics). */
  cells: Record<string, BaseCellValue>;
  position?: string;
  requestId?: string;
}
export interface DeleteRowReq { rowId: string; pageId: string; requestId?: string; }
export interface DeleteManyRowsReq { pageId: string; rowIds: string[]; requestId?: string; }
export interface ReorderRowReq { rowId: string; pageId: string; position: string; requestId?: string; }

// Views
export interface ListViewsReq { pageId: string; }
export interface CreateViewReq { pageId: string; name: string; type?: BaseViewType; config?: IBaseViewConfig; }
export interface UpdateViewReq {
  viewId: string;
  pageId: string;
  name?: string;
  type?: BaseViewType;
  /** config is a shallow patch merged over the stored config. */
  config?: Partial<IBaseViewConfig>;
  position?: string;
}
export interface DeleteViewReq { viewId: string; pageId: string; }

// ---------------------------------------------------------------------------
// Realtime (socket.io) event names — base room subscribe/unsubscribe
// ---------------------------------------------------------------------------

export const BASE_WS_EVENTS = {
  subscribe: "base:subscribe",
  unsubscribe: "base:unsubscribe",
  propertyCreated: "base:property:created",
  propertyUpdated: "base:property:updated",
  propertyDeleted: "base:property:deleted",
  propertyReordered: "base:property:reordered",
  rowCreated: "base:row:created",
  rowUpdated: "base:row:updated",
  rowDeleted: "base:row:deleted",
  rowReordered: "base:row:reordered",
  rowsUpdated: "base:rows:updated",
  rowsDeleted: "base:rows:deleted",
  viewCreated: "base:view:created",
  viewUpdated: "base:view:updated",
  viewDeleted: "base:view:deleted",
  schemaBumped: "base:schema:bumped",
  formulaRecomputeStarted: "base:formula:recompute:started",
  formulaRecomputeCompleted: "base:formula:recompute:completed",
} as const;
