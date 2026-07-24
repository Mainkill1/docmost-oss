import type {
  BaseCellValue,
  FilterOperator,
  IBaseTypeOptions,
} from "@/features/base/types/base.types";

/**
 * Shared helpers for the "value" field cluster (Unit F1): text/longText/number/
 * checkbox/url/email + the read-only system date/person types. Kept free of JSX
 * so both renderers and editors can import coercion/format/operator helpers.
 */

// ---------------------------------------------------------------------------
// Operator subsets (each drawn from the frozen FilterOperator union in §3)
// ---------------------------------------------------------------------------

/** text / longText / url / email. */
export const TEXT_OPERATORS: FilterOperator[] = [
  "eq",
  "neq",
  "contains",
  "ncontains",
  "startsWith",
  "endsWith",
  "isEmpty",
  "isNotEmpty",
];

/** number. */
export const NUMBER_OPERATORS: FilterOperator[] = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "isEmpty",
  "isNotEmpty",
];

/** checkbox. */
export const BOOLEAN_OPERATORS: FilterOperator[] = [
  "eq",
  "isEmpty",
  "isNotEmpty",
];

/** createdAt / lastEditedAt. */
export const DATE_OPERATORS: FilterOperator[] = [
  "before",
  "after",
  "onOrBefore",
  "onOrAfter",
  "isWithin",
  "isEmpty",
  "isNotEmpty",
];

/** lastEditedBy (single-person, id-valued). */
export const PERSON_OPERATORS: FilterOperator[] = [
  "eq",
  "neq",
  "isEmpty",
  "isNotEmpty",
];

// ---------------------------------------------------------------------------
// Value coercion (cells are loosely-typed BaseCellValue)
// ---------------------------------------------------------------------------

/** A cell value rendered as an edit-box string ("" for empty/nullish). */
export function cellToString(value: BaseCellValue): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  return "";
}

/** A cell value coerced to a finite number, or null when not numeric. */
export function cellToNumber(value: BaseCellValue): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const n = Number(value.replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** A cell value coerced to a boolean (checkbox). */
export function cellToBool(value: BaseCellValue): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string")
    return ["true", "t", "yes", "1"].includes(value.trim().toLowerCase());
  if (typeof value === "number") return value !== 0;
  return false;
}

/** A cell value coerced to a single id string (person-like), or null. */
export function cellToId(value: BaseCellValue): string | null {
  if (typeof value === "string") return value || null;
  if (Array.isArray(value)) {
    const first = value.find((v) => typeof v === "string" && v);
    return (first as string) ?? null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Number formatting (respects `format`/`precision`/`separators`/currency)
// ---------------------------------------------------------------------------

/** Group-separator style: "," → 1,234.5 ; " " → 1 234.5 ; "none" → 1234.5 . */
function groupSeparator(separators?: string): string {
  if (separators === "none" || separators === "") return "";
  if (separators === "space" || separators === " ") return " ";
  return ",";
}

function applyGrouping(intPart: string, sep: string): string {
  if (!sep) return intPart;
  const neg = intPart.startsWith("-");
  const digits = neg ? intPart.slice(1) : intPart;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return neg ? `-${grouped}` : grouped;
}

/** Format a raw number per type_options (used by renderers, not editors). */
export function formatNumber(
  raw: number,
  options?: IBaseTypeOptions | null,
): string {
  const precision =
    typeof options?.precision === "number" && options.precision >= 0
      ? Math.min(options.precision, 20)
      : undefined;

  const sep = groupSeparator(options?.separators);
  const fixed =
    precision !== undefined ? raw.toFixed(precision) : String(raw);
  const [intPart, fracPart] = fixed.split(".");
  const body =
    applyGrouping(intPart, sep) + (fracPart ? `.${fracPart}` : "");

  switch (options?.format) {
    case "currency": {
      const symbol = options?.currencySymbol ?? currencySymbolFor(options?.currencyCode);
      return symbol ? `${symbol}${body}` : body;
    }
    case "percent":
      return `${body}%`;
    case "progress":
    case "plain":
    default:
      return body;
  }
}

/** Minimal currency-code → symbol map; falls back to the code itself. */
function currencySymbolFor(code?: string): string {
  if (!code) return "";
  const map: Record<string, string> = {
    USD: "$",
    EUR: "€",
    GBP: "£",
    JPY: "¥",
    CNY: "¥",
    INR: "₹",
  };
  return map[code] ?? `${code} `;
}

/** Clamp a raw number to a 0–100 progress percentage. */
export function toProgressPercent(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(100, raw));
}

// ---------------------------------------------------------------------------
// URL / email helpers
// ---------------------------------------------------------------------------

export function isValidUrl(value: string): boolean {
  if (!value) return false;
  try {
    const u = new URL(value.includes("://") ? value : `https://${value}`);
    return Boolean(u.hostname);
  } catch {
    return false;
  }
}

/** Prefix a bare URL with https:// so an <a href> navigates off-app. */
export function toHref(value: string): string {
  return value.includes("://") ? value : `https://${value}`;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
