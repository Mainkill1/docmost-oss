import { RawBuilder, sql } from 'kysely';
import { BaseProperty } from '@docmost/db/types/entity.types';
import { BasePropertyType, FormulaResultType } from '../base.types';
import { CellKind, cellKindForType } from '../base.constants';

export interface CellExpr {
  /** SQL fragment yielding the coerced, comparable value for the property. */
  sql: RawBuilder<unknown>;
  kind: CellKind;
  /** whether the expression can be NULL (drives keyset null-ordering logic). */
  nullable: boolean;
}

/**
 * Build the coerced SQL expression for a property on a `base_rows` row, using
 * the AGPL migration's IMMUTABLE `base_cell_*` helpers for JSONB-stored cells,
 * or the row's own columns for system types. Column identifiers are literal
 * (never user input); only the property id is bound as a parameter.
 */
export function buildCellExpr(property: BaseProperty): CellExpr {
  const type = property.type as BasePropertyType;
  const propId = property.id;

  switch (type) {
    case 'createdAt':
      return { sql: sql`"created_at"`, kind: 'timestamptz', nullable: false };
    case 'lastEditedAt':
      return { sql: sql`"updated_at"`, kind: 'timestamptz', nullable: false };
    case 'lastEditedBy':
      return {
        sql: sql`coalesce("last_updated_by_id"::text, "creator_id"::text)`,
        kind: 'text',
        nullable: true,
      };
    case 'formula': {
      const resultType = extractFormulaResultType(property);
      const kind = cellKindForType('formula', resultType);
      return { sql: cellFn(kind, propId), kind, nullable: true };
    }
    default: {
      const kind = cellKindForType(type);
      return { sql: cellFn(kind, propId), kind, nullable: true };
    }
  }
}

function cellFn(kind: CellKind, propId: string): RawBuilder<unknown> {
  switch (kind) {
    case 'numeric':
      return sql`base_cell_numeric("cells", ${propId})`;
    case 'bool':
      return sql`base_cell_bool("cells", ${propId})`;
    case 'timestamptz':
      return sql`base_cell_timestamptz("cells", ${propId})`;
    case 'array':
      return sql`base_cell_array("cells", ${propId})`;
    case 'text':
    default:
      return sql`base_cell_text("cells", ${propId})`;
  }
}

function extractFormulaResultType(
  property: BaseProperty,
): FormulaResultType | undefined {
  const opts = property.typeOptions as
    | { formula?: { resultType?: FormulaResultType } }
    | null
    | undefined;
  return opts?.formula?.resultType;
}
