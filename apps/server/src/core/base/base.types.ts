/**
 * Server-side mirror of the FROZEN wire contract
 * (`apps/client/src/features/base/types/base.types.ts`). The server and client
 * live in separate TS projects, so the shapes are re-declared here rather than
 * imported. Keep in lockstep with the client contract (additive-only once
 * downstream units are in flight).
 */

export type BasePropertyType =
  | 'text'
  | 'longText'
  | 'number'
  | 'select'
  | 'status'
  | 'multiSelect'
  | 'date'
  | 'person'
  | 'file'
  | 'page'
  | 'checkbox'
  | 'url'
  | 'email'
  | 'formula'
  | 'createdAt'
  | 'lastEditedAt'
  | 'lastEditedBy';

export interface IBaseChoice {
  id: string;
  name: string;
  color?: string;
  category?: 'todo' | 'inProgress' | 'complete';
}

export type NumberFormat = 'plain' | 'currency' | 'percent' | 'progress';
export type TimeFormat = '12h' | '24h';

export type FormulaResultType =
  | 'number'
  | 'string'
  | 'boolean'
  | 'date'
  | 'null';

export interface FormulaTypeOptions {
  source: string;
  ast: unknown;
  resultType: FormulaResultType;
  dependencies: string[];
  astVersion: 1;
  formatOptions?: Record<string, unknown>;
}

export interface IBaseTypeOptions {
  richText?: boolean;
  defaultValue?: unknown;
  format?: NumberFormat;
  separators?: string;
  precision?: number;
  currencyCode?: string;
  currencySymbol?: string;
  choices?: IBaseChoice[];
  choiceOrder?: string[];
  disableColors?: boolean;
  dateFormat?: string;
  timeFormat?: TimeFormat;
  includeTime?: boolean;
  allowMultiple?: boolean;
  formula?: FormulaTypeOptions;
}

export interface IBaseProperty {
  id: string;
  pageId: string;
  name: string;
  type: BasePropertyType;
  position: string;
  typeOptions?: IBaseTypeOptions | null;
  isPrimary: boolean;
  schemaVersion: number;
  pendingType?: BasePropertyType | null;
  pendingTypeOptions?: IBaseTypeOptions | null;
  createdAt: string;
  updatedAt: string;
}

export type BaseCellValue =
  | string
  | number
  | boolean
  | null
  | string[]
  | Record<string, unknown>;

export interface IBaseRow {
  id: string;
  pageId: string;
  cells: Record<string, BaseCellValue>;
  position: string;
  creatorId?: string | null;
  lastUpdatedById?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IBaseReferences {
  users?: Record<string, { name: string; avatarUrl?: string | null }>;
  pages?: Record<
    string,
    { id: string; title: string | null; slugId?: string; icon?: string | null }
  >;
}

export type BaseViewType = 'table' | 'kanban' | 'calendar';
export type SortDirection = 'asc' | 'desc';

export interface IBaseSort {
  propertyId: string;
  direction: SortDirection;
}

export type FilterOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'ncontains'
  | 'startsWith'
  | 'endsWith'
  | 'isEmpty'
  | 'isNotEmpty'
  | 'before'
  | 'after'
  | 'onOrBefore'
  | 'onOrAfter'
  | 'any'
  | 'none'
  | 'all'
  | 'isWithin';

export type RelativeDateAnchor =
  | 'today'
  | 'tomorrow'
  | 'yesterday'
  | 'oneWeekAgo'
  | 'oneWeekFromNow'
  | 'oneMonthAgo'
  | 'oneMonthFromNow';

export type DateRangeUnit = 'week' | 'month' | 'year';
export type DateRangeDir = 'past' | 'this' | 'next';

export type DateFilterValue =
  | { mode: 'exact'; date: string }
  | { mode: 'relative'; anchor: RelativeDateAnchor }
  | { mode: 'range'; dir: DateRangeDir; unit: DateRangeUnit };

export type FilterNode = FilterCondition | FilterGroup;

export interface FilterCondition {
  propertyId: string;
  op: FilterOperator;
  value?: unknown;
}

export interface FilterGroup {
  op: 'and' | 'or';
  children: FilterNode[];
}

export interface IBaseViewConfig {
  sorts?: IBaseSort[];
  filter?: FilterNode;
  visiblePropertyIds?: string[];
  hiddenPropertyIds?: string[];
  propertyWidths?: Record<string, number>;
  propertyOrder?: string[];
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

export interface IBasePermissions {
  canEdit: boolean;
  hasRestriction: boolean;
}

export interface IBase {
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

export interface Paginated<T> {
  items: T[];
  nextCursor?: string | null;
  hasMore: boolean;
}

export interface ListRowsRes extends Paginated<IBaseRow> {
  references: IBaseReferences;
}

export interface UpdatePropertyRes {
  property: IBaseProperty;
  jobId: string | null;
}

export function isFilterGroup(node: FilterNode): node is FilterGroup {
  return (
    Array.isArray((node as FilterGroup).children) &&
    ((node as FilterGroup).op === 'and' || (node as FilterGroup).op === 'or')
  );
}
