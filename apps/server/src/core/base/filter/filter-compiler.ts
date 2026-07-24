import { RawBuilder, sql } from 'kysely';
import { BaseProperty } from '@docmost/db/types/entity.types';
import {
  FilterCondition,
  FilterNode,
  FilterOperator,
  isFilterGroup,
} from '../base.types';
import { buildCellExpr } from './cell-expr';
import { resolveDateFilter } from './date-resolver';

type Bool = RawBuilder<boolean>;

const TRUE = sql<boolean>`true`;
const FALSE = sql<boolean>`false`;

/**
 * Compile a FilterNode (nested and/or tree) into a single parameterized SQL
 * boolean expression over a `base_rows` row. Property values are extracted with
 * the immutable `base_cell_*` helpers so all matching runs inside Postgres.
 *
 * Unknown property ids and unsupported operator/type combinations degrade to
 * TRUE (no-op) rather than erroring — a stale saved filter never 500s a view.
 * Returns null when there is nothing to filter (caller omits the WHERE).
 *
 * Example: `{op:'and', children:[
 *    {propertyId:'prpAge', op:'gte', value:18},
 *    {op:'or', children:[
 *       {propertyId:'prpCity', op:'eq', value:'NYC'},
 *       {propertyId:'prpTags', op:'any', value:['vip']}]}]}`
 * compiles to (roughly):
 *   ( (base_cell_numeric("cells",$1) >= $2)
 *     AND ( (base_cell_text("cells",$3) = $4)
 *           OR (base_cell_array("cells",$5) ?| $6::text[]) ) )
 */
export function compileFilter(
  filter: FilterNode | undefined | null,
  propertyById: Map<string, BaseProperty>,
  now: Date = new Date(),
): Bool | null {
  if (!filter) return null;
  const expr = compileNode(filter, propertyById, now);
  // A pure TRUE means the filter matches everything -> omit it.
  if (expr === TRUE) return null;
  return expr;
}

function compileNode(
  node: FilterNode,
  props: Map<string, BaseProperty>,
  now: Date,
): Bool {
  if (isFilterGroup(node)) {
    const children = node.children
      .map((c) => compileNode(c, props, now))
      .filter((c) => c !== TRUE);
    if (children.length === 0) return TRUE;
    if (children.length === 1) return children[0];
    return joinBool(children, node.op === 'or' ? 'or' : 'and');
  }
  return compileCondition(node, props, now);
}

function joinBool(parts: Bool[], sep: 'and' | 'or'): Bool {
  const joined = parts.reduce((acc, p, i) =>
    i === 0 ? p : (sql`${acc} ${sql.raw(sep)} ${p}` as Bool),
  );
  return sql<boolean>`(${joined})`;
}

function compileCondition(
  cond: FilterCondition,
  props: Map<string, BaseProperty>,
  now: Date,
): Bool {
  const property = props.get(cond.propertyId);
  if (!property) return TRUE; // unknown property -> no-op
  const { sql: expr, kind } = buildCellExpr(property);
  const op = cond.op;
  const value = cond.value;

  // Emptiness operators are kind-agnostic.
  if (op === 'isEmpty') return emptyExpr(expr, kind, true);
  if (op === 'isNotEmpty') return emptyExpr(expr, kind, false);

  switch (kind) {
    case 'numeric':
      return numericOp(expr, op, value);
    case 'bool':
      return boolOp(expr, op, value);
    case 'timestamptz':
      return dateOp(expr, op, value, now);
    case 'array':
      return arrayOp(expr, op, value);
    case 'text':
    default:
      return textOp(expr, op, value);
  }
}

// --- emptiness ---------------------------------------------------------------

function emptyExpr(
  expr: RawBuilder<unknown>,
  kind: string,
  wantEmpty: boolean,
): Bool {
  if (kind === 'array') {
    const empty = sql<boolean>`(${expr} is null or jsonb_array_length(coalesce(${expr}, '[]'::jsonb)) = 0)`;
    return wantEmpty ? empty : sql<boolean>`(not ${empty})`;
  }
  if (kind === 'text') {
    const empty = sql<boolean>`(${expr} is null or ${expr} = '')`;
    return wantEmpty ? empty : sql<boolean>`(not ${empty})`;
  }
  return wantEmpty
    ? sql<boolean>`(${expr} is null)`
    : sql<boolean>`(${expr} is not null)`;
}

// --- text --------------------------------------------------------------------

function likePattern(value: unknown, wrap: (s: string) => string): string {
  const esc = String(value ?? '').replace(/([%_\\])/g, '\\$1');
  return wrap(esc);
}

function textOp(
  expr: RawBuilder<unknown>,
  op: FilterOperator,
  value: unknown,
): Bool {
  switch (op) {
    case 'eq':
      return sql<boolean>`(${expr} = ${String(value ?? '')})`;
    case 'neq':
      return sql<boolean>`(${expr} is distinct from ${String(value ?? '')})`;
    case 'contains':
      return sql<boolean>`(${expr} ilike ${likePattern(value, (s) => `%${s}%`)} escape '\\')`;
    case 'ncontains':
      return sql<boolean>`(${expr} is null or ${expr} not ilike ${likePattern(value, (s) => `%${s}%`)} escape '\\')`;
    case 'startsWith':
      return sql<boolean>`(${expr} ilike ${likePattern(value, (s) => `${s}%`)} escape '\\')`;
    case 'endsWith':
      return sql<boolean>`(${expr} ilike ${likePattern(value, (s) => `%${s}`)} escape '\\')`;
    default:
      return TRUE;
  }
}

// --- numeric -----------------------------------------------------------------

function numericOp(
  expr: RawBuilder<unknown>,
  op: FilterOperator,
  value: unknown,
): Bool {
  const num = Number(value);
  if (
    op !== 'eq' &&
    op !== 'neq' &&
    (value === null || value === undefined || Number.isNaN(num))
  ) {
    return TRUE;
  }
  const p = sql`${Number.isNaN(num) ? 0 : num}::numeric`;
  switch (op) {
    case 'eq':
      return sql<boolean>`(${expr} = ${p})`;
    case 'neq':
      return sql<boolean>`(${expr} is distinct from ${p})`;
    case 'gt':
      return sql<boolean>`(${expr} > ${p})`;
    case 'gte':
      return sql<boolean>`(${expr} >= ${p})`;
    case 'lt':
      return sql<boolean>`(${expr} < ${p})`;
    case 'lte':
      return sql<boolean>`(${expr} <= ${p})`;
    default:
      return TRUE;
  }
}

// --- boolean -----------------------------------------------------------------

function boolOp(
  expr: RawBuilder<unknown>,
  op: FilterOperator,
  value: unknown,
): Bool {
  const b = value === true || value === 'true' || value === 1 || value === '1';
  const p = sql`${b}::boolean`;
  switch (op) {
    case 'eq':
      return sql<boolean>`(${expr} = ${p})`;
    case 'neq':
      return sql<boolean>`(${expr} is distinct from ${p})`;
    default:
      return TRUE;
  }
}

// --- date --------------------------------------------------------------------

function dateOp(
  expr: RawBuilder<unknown>,
  op: FilterOperator,
  value: unknown,
  now: Date,
): Bool {
  const r = resolveDateFilter(value, now);
  if (!r) return TRUE;
  const startP = sql`${r.start.toISOString()}::timestamptz`;
  const endP = sql`${r.end.toISOString()}::timestamptz`;
  const pointP = r.instant
    ? sql`${r.instant.toISOString()}::timestamptz`
    : startP;
  const isPoint = !!r.instant && r.start.getTime() === r.end.getTime();

  switch (op) {
    case 'eq':
      return isPoint
        ? sql<boolean>`(${expr} = ${pointP})`
        : sql<boolean>`(${expr} >= ${startP} and ${expr} < ${endP})`;
    case 'neq':
      return isPoint
        ? sql<boolean>`(${expr} is distinct from ${pointP})`
        : sql<boolean>`(${expr} is null or ${expr} < ${startP} or ${expr} >= ${endP})`;
    case 'before':
      return sql<boolean>`(${expr} < ${startP})`;
    case 'onOrBefore':
      return isPoint
        ? sql<boolean>`(${expr} <= ${pointP})`
        : sql<boolean>`(${expr} < ${endP})`;
    case 'after':
      return isPoint
        ? sql<boolean>`(${expr} > ${pointP})`
        : sql<boolean>`(${expr} >= ${endP})`;
    case 'onOrAfter':
      return sql<boolean>`(${expr} >= ${startP})`;
    case 'isWithin':
      return sql<boolean>`(${expr} >= ${startP} and ${expr} < ${endP})`;
    default:
      return TRUE;
  }
}

// --- array (multiSelect / person / file) ------------------------------------

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (value === null || value === undefined) return [];
  return [String(value)];
}

function arrayOp(
  expr: RawBuilder<unknown>,
  op: FilterOperator,
  value: unknown,
): Bool {
  const wanted = toStringArray(value);
  if (wanted.length === 0) return TRUE;
  const arrP = sql`${wanted}::text[]`;
  const anyMatch = sql<boolean>`(${expr} ?| ${arrP})`;
  switch (op) {
    case 'any':
    case 'contains':
      return sql<boolean>`(${expr} is not null and ${anyMatch})`;
    case 'all':
      return sql<boolean>`(${expr} is not null and ${expr} ?& ${arrP})`;
    case 'none':
    case 'ncontains':
      return sql<boolean>`(${expr} is null or not ${anyMatch})`;
    case 'eq':
      return sql<boolean>`(${expr} is not null and ${expr} ?& ${arrP} and jsonb_array_length(coalesce(${expr}, '[]'::jsonb)) = ${wanted.length})`;
    default:
      return TRUE;
  }
}
