import type {
  BasePropertyType,
  FormulaResultType,
} from './base.types';

/**
 * How a property's cell value is coerced/compared in Postgres. Chooses which
 * `base_cell_*` immutable helper (from the AGPL bases migration) the filter and
 * sort engine uses, and how a keyset-cursor value for that column is cast.
 */
export type CellKind = 'text' | 'numeric' | 'bool' | 'timestamptz' | 'array';

/** Row-listing keyset page bounds. */
export const DEFAULT_ROW_LIMIT = 50;
export const MAX_ROW_LIMIT = 200;

/** Base listing page bounds. */
export const DEFAULT_BASE_LIMIT = 50;
export const MAX_BASE_LIMIT = 200;

/** CSV export drains rows through the keyset in bounded batches (low-memory). */
export const CSV_EXPORT_BATCH = 500;

/** The 17 property types (mirror of the frozen wire contract). */
export const SYSTEM_PROPERTY_TYPES: ReadonlySet<BasePropertyType> = new Set<
  BasePropertyType
>(['formula', 'createdAt', 'lastEditedAt', 'lastEditedBy']);

/**
 * Non-system property type -> storage/coercion kind. System types are resolved
 * separately (they read row columns, not `cells`).
 */
const CELL_KIND_BY_TYPE: Partial<Record<BasePropertyType, CellKind>> = {
  text: 'text',
  longText: 'text',
  url: 'text',
  email: 'text',
  select: 'text',
  status: 'text',
  page: 'text',
  number: 'numeric',
  checkbox: 'bool',
  date: 'timestamptz',
  multiSelect: 'array',
  person: 'array',
  file: 'array',
};

/** Map a formula's declared result type to a comparison kind. */
export function formulaResultKind(resultType?: FormulaResultType): CellKind {
  switch (resultType) {
    case 'number':
      return 'numeric';
    case 'boolean':
      return 'bool';
    case 'date':
      return 'timestamptz';
    default:
      return 'text';
  }
}

/**
 * The comparison kind for a property. For `formula`, the caller passes the
 * compiled result type. System date types compare as timestamptz, lastEditedBy
 * as text — but those are resolved via row columns in the expression builder, so
 * this only classifies the value domain.
 */
export function cellKindForType(
  type: BasePropertyType,
  formulaResultType?: FormulaResultType,
): CellKind {
  if (type === 'formula') return formulaResultKind(formulaResultType);
  if (type === 'createdAt' || type === 'lastEditedAt') return 'timestamptz';
  if (type === 'lastEditedBy') return 'text';
  return CELL_KIND_BY_TYPE[type] ?? 'text';
}

/**
 * Whether changing a property from `from` to `to` requires rewriting every
 * row's stored cell (different value domain). When true, updateProperty stages
 * pending_* and returns a jobId (the actual rewrite is Unit H).
 */
export function needsCellRewrite(
  from: BasePropertyType,
  to: BasePropertyType,
): boolean {
  if (from === to) return false;
  return cellKindForType(from) !== cellKindForType(to);
}

/** Seeded status choices for the `status` type / kanban template. */
export function defaultStatusChoices(
  genId: () => string,
): {
  choices: Array<{
    id: string;
    name: string;
    color: string;
    category: 'todo' | 'inProgress' | 'complete';
  }>;
  choiceOrder: string[];
} {
  const todo = genId();
  const doing = genId();
  const done = genId();
  return {
    choices: [
      { id: todo, name: 'To do', color: 'gray', category: 'todo' },
      { id: doing, name: 'In progress', color: 'blue', category: 'inProgress' },
      { id: done, name: 'Done', color: 'green', category: 'complete' },
    ],
    choiceOrder: [todo, doing, done],
  };
}
