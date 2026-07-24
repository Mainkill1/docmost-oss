import { RawBuilder, sql } from 'kysely';
import { BaseProperty } from '@docmost/db/types/entity.types';
import { IBaseSort } from '../base.types';
import { CellKind } from '../base.constants';
import { buildCellExpr } from './cell-expr';

type Bool = RawBuilder<boolean>;

export interface SortField {
  expr: RawBuilder<unknown>;
  dir: 'asc' | 'desc';
  kind: CellKind;
  nullable: boolean;
  /** result-set alias the cursor value is read from ('position' for default). */
  alias: string;
}

/**
 * Build the ordered sort spec for a row page. When `sorts` resolves to nothing
 * usable, falls back to the base's stable physical order `position COLLATE "C"`
 * (hits `idx_base_rows_page_alive`). The row id (uuid v7) is always appended as
 * the final unique tiebreaker by the keyset predicate, guaranteeing a total
 * order for cursoring.
 */
export function buildSortSpec(
  sorts: IBaseSort[] | undefined,
  propertyById: Map<string, BaseProperty>,
): SortField[] {
  const fields: SortField[] = [];
  if (sorts && sorts.length) {
    sorts.forEach((s, i) => {
      const prop = propertyById.get(s.propertyId);
      if (!prop) return;
      const cell = buildCellExpr(prop);
      fields.push({
        expr: cell.sql,
        dir: s.direction === 'desc' ? 'desc' : 'asc',
        kind: cell.kind,
        nullable: cell.nullable,
        alias: `__s${i}`,
      });
    });
  }
  if (fields.length === 0) {
    fields.push({
      expr: sql`"position" collate "C"`,
      dir: 'asc',
      kind: 'text',
      nullable: false,
      alias: 'position',
    });
  }
  return fields;
}

function boundParam(kind: CellKind, v: string): RawBuilder<unknown> {
  switch (kind) {
    case 'numeric':
      return sql`${v}::numeric`;
    case 'timestamptz':
      return sql`${v}::timestamptz`;
    case 'bool':
      return sql`${v}::boolean`;
    case 'array':
    case 'text':
    default:
      return sql`${v}`;
  }
}

/** `>` for asc, `<` for desc (the "strictly after cursor" direction). */
function gtExpr(f: SortField, v: string | null): Bool {
  if (v === null) {
    // asc = NULLS LAST: nothing sorts after a null at this key.
    // desc = NULLS FIRST: any non-null sorts after a null.
    return f.dir === 'asc'
      ? sql<boolean>`false`
      : sql<boolean>`(${f.expr} is not null)`;
  }
  const p = boundParam(f.kind, v);
  if (!f.nullable) {
    return f.dir === 'asc'
      ? sql<boolean>`(${f.expr} > ${p})`
      : sql<boolean>`(${f.expr} < ${p})`;
  }
  if (f.dir === 'asc') {
    // NULLS LAST: a null value sorts after the non-null cursor value.
    return sql<boolean>`(${f.expr} is null or ${f.expr} > ${p})`;
  }
  // desc, NULLS FIRST: nulls already passed; only smaller non-nulls follow.
  return sql<boolean>`(${f.expr} is not null and ${f.expr} < ${p})`;
}

function eqExpr(f: SortField, v: string | null): Bool {
  if (v === null) return sql<boolean>`(${f.expr} is null)`;
  const p = boundParam(f.kind, v);
  return sql<boolean>`(${f.expr} = ${p})`;
}

/**
 * Build the keyset "row is strictly after the cursor" predicate for an ORDER BY
 * of `fields..., id ASC`, given the cursor's per-field values and id. Encodes
 * the standard lexicographic OR-chain, with null-aware comparisons matching
 * Postgres' default NULLS LAST (asc) / NULLS FIRST (desc) ordering.
 */
export function keysetAfter(
  fields: SortField[],
  values: (string | null)[],
  cursorId: string,
): Bool {
  const parts: Bool[] = [];
  const eqAccum: Bool[] = [];
  fields.forEach((f, i) => {
    const v = values[i] ?? null;
    const clause = [...eqAccum, gtExpr(f, v)];
    parts.push(andAll(clause));
    eqAccum.push(eqExpr(f, v));
  });
  parts.push(andAll([...eqAccum, sql<boolean>`("id" > ${cursorId})`]));
  return orAll(parts);
}

function andAll(parts: Bool[]): Bool {
  const joined = parts.reduce((a, p, i) =>
    i === 0 ? p : (sql`${a} and ${p}` as Bool),
  );
  return sql<boolean>`(${joined})`;
}

function orAll(parts: Bool[]): Bool {
  const joined = parts.reduce((a, p, i) =>
    i === 0 ? p : (sql`${a} or ${p}` as Bool),
  );
  return sql<boolean>`(${joined})`;
}

/** Normalize a raw DB sort-key value into the cursor's string|null form. */
export function normalizeCursorValue(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === 'boolean') return raw ? 'true' : 'false';
  return String(raw);
}
