import { SYSTEM_PROPERTY_TYPES } from '../base.constants';
import {
  BaseCellValue,
  BasePropertyType,
  IBaseChoice,
  IBaseTypeOptions,
} from '../base.types';

/**
 * Type-conversion coercion matrix (Work Unit H).
 *
 * A single pure function, {@link coerceCell}, maps ONE stored cell value from a
 * property's old type to its new type. It is deliberately allocation-light and
 * side-effect free: the conversion job calls it once per row and writes the
 * result with a targeted `jsonb_set_many` patch.
 *
 * Rules (spec §2 "Type conversion"):
 *  - Anything involving `formula` (either side) or a system type
 *    (createdAt/lastEditedAt/lastEditedBy) clears the cell — those values are
 *    computed / derived from row columns, never a convertible stored cell.
 *  - `-> text/longText/url/email` stringifies (choice ids resolve to names).
 *  - `text -> number` parses numeric-looking input, else clears.
 *  - `-> checkbox` truthy-parses.
 *  - `-> date` parses ISO / date-like strings, else clears.
 *  - `select <-> multiSelect` wraps a single id in an array / takes the first.
 *  - `text -> select/status` matches an existing target choice by name, else
 *    clears.
 *  - Anything the target type cannot meaningfully represent clears the cell.
 *
 * "Clear" is represented by returning `null`; the caller turns that into a
 * `jsonb_set_many` key-delete (absence), matching how an empty cell is stored.
 */

export interface ConvertCtx {
  fromType: BasePropertyType;
  toType: BasePropertyType;
  /** The property's live (old) type_options — source choices for name lookup. */
  sourceOptions?: IBaseTypeOptions | null;
  /** The staged pending_type_options — target choices for name matching. */
  targetOptions?: IBaseTypeOptions | null;
}

/** Choice ids/names live in these types' `choices[]`. */
function choicesOf(options?: IBaseTypeOptions | null): IBaseChoice[] {
  return options?.choices ?? [];
}

function choiceNameById(
  options: IBaseTypeOptions | null | undefined,
  id: string,
): string | null {
  for (const c of choicesOf(options)) {
    if (c.id === id) return c.name;
  }
  return null;
}

function choiceIdByName(
  options: IBaseTypeOptions | null | undefined,
  name: string,
): string | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;
  for (const c of choicesOf(options)) {
    if (c.name.trim().toLowerCase() === needle) return c.id;
  }
  return null;
}

/** Truthy/falsy string forms accepted by `-> checkbox`, mirroring base_cell_bool. */
const TRUTHY = new Set(['true', 't', 'yes', 'y', '1', 'on']);
const FALSY = new Set(['false', 'f', 'no', 'n', '0', 'off', '']);

/**
 * A source cell rendered to a display string. Resolves select/status ids and
 * multiSelect id-arrays to their choice *names* (via source options); other
 * arrays join their elements. Returns null for values with no textual form
 * (e.g. an in-band error object).
 */
function textForm(value: unknown, ctx: ConvertCtx): string | null {
  const { fromType, sourceOptions } = ctx;

  if (Array.isArray(value)) {
    if (fromType === 'multiSelect') {
      return value
        .map((v) => choiceNameById(sourceOptions, String(v)) ?? String(v))
        .join(', ');
    }
    return value.map((v) => (v == null ? '' : String(v))).join(', ');
  }
  if (fromType === 'select' || fromType === 'status') {
    return choiceNameById(sourceOptions, String(value)) ?? String(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'string') return value;
  if (value != null && typeof value === 'object') return null;
  return value == null ? null : String(value);
}

function toTextTarget(value: unknown, ctx: ConvertCtx): BaseCellValue | null {
  const t = textForm(value, ctx);
  if (t == null) return null;
  return t.length ? t : null;
}

function toNumberTarget(value: unknown, ctx: ConvertCtx): BaseCellValue | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const t = textForm(value, ctx);
  if (t == null) return null;
  const trimmed = t.trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function toCheckboxTarget(value: unknown, ctx: ConvertCtx): BaseCellValue | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const t = textForm(value, ctx);
  if (t == null) return null;
  const key = t.trim().toLowerCase();
  if (TRUTHY.has(key)) return true;
  if (FALSY.has(key)) return false;
  return null;
}

function toDateTarget(value: unknown): BaseCellValue | null {
  // A date cell stores an ISO-8601 string; only string/date-like input converts.
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

/** Target select/status: a single choice id. */
function toChoiceTarget(value: unknown, ctx: ConvertCtx): BaseCellValue | null {
  // multiSelect/person/file -> select: take the first array element.
  if (Array.isArray(value)) {
    const first = value.find((v) => typeof v === 'string') as string | undefined;
    return first ?? null;
  }
  // Everything else -> match an existing target choice by (rendered) name.
  const t = textForm(value, ctx);
  if (t == null) return null;
  return choiceIdByName(ctx.targetOptions, t);
}

/** Target multiSelect: an array of choice ids. */
function toMultiSelectTarget(
  value: unknown,
  ctx: ConvertCtx,
): BaseCellValue | null {
  if (Array.isArray(value)) {
    const ids = value.filter((v): v is string => typeof v === 'string');
    return ids.length ? ids : null;
  }
  // select/status -> multiSelect: wrap the single id in an array.
  if (
    (ctx.fromType === 'select' || ctx.fromType === 'status') &&
    typeof value === 'string'
  ) {
    return value ? [value] : null;
  }
  // text/number -> multiSelect: match one target choice by name.
  const t = textForm(value, ctx);
  if (t == null) return null;
  const id = choiceIdByName(ctx.targetOptions, t);
  return id ? [id] : null;
}

/** person/file targets hold arrays of ids/attachments; only arrays survive. */
function toArrayIdentity(value: unknown): BaseCellValue | null {
  if (!Array.isArray(value)) return null;
  return value.length ? (value as BaseCellValue) : null;
}

/** page target holds a single page id; only an array's first id survives. */
function toPageTarget(value: unknown): BaseCellValue | null {
  if (Array.isArray(value)) {
    const first = value.find((v) => typeof v === 'string') as string | undefined;
    return first ?? null;
  }
  return null;
}

/**
 * Coerce one stored cell value for a property being converted `fromType ->
 * toType`. Returns the new stored value, or `null` to CLEAR the cell (the caller
 * deletes the key). Never throws — an unconvertible value clears rather than
 * failing the row.
 */
export function coerceCell(
  value: unknown,
  ctx: ConvertCtx,
): BaseCellValue | null {
  const { fromType, toType } = ctx;

  // Formula (computed) and system types (createdAt/lastEditedAt/lastEditedBy)
  // never carry a convertible stored cell — either direction clears.
  if (SYSTEM_PROPERTY_TYPES.has(toType) || SYSTEM_PROPERTY_TYPES.has(fromType)) {
    return null;
  }
  if (value === null || value === undefined) return null;

  switch (toType) {
    case 'text':
    case 'longText':
    case 'url':
    case 'email':
      return toTextTarget(value, ctx);
    case 'number':
      return toNumberTarget(value, ctx);
    case 'checkbox':
      return toCheckboxTarget(value, ctx);
    case 'date':
      return toDateTarget(value);
    case 'select':
    case 'status':
      return toChoiceTarget(value, ctx);
    case 'multiSelect':
      return toMultiSelectTarget(value, ctx);
    case 'person':
    case 'file':
      return toArrayIdentity(value);
    case 'page':
      return toPageTarget(value);
    default:
      return null;
  }
}
