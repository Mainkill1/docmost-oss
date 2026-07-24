/**
 * Coercion + guard helpers shared by function implementations.
 * Pure; no evaluator import.
 */

import type { CellValue, ErrorCell } from "../types";
import { isError, errTypeMismatch, errDateInvalid } from "../error";
import { toDec, Dec, decToNumber } from "../number";

/** Coerce a value to a decimal, or return an error cell. */
export function asDec(v: CellValue): Dec | ErrorCell {
  if (isError(v)) return v;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return errTypeMismatch("Non-finite number");
    return toDec(v);
  }
  if (typeof v === "boolean") return toDec(v ? 1 : 0);
  if (typeof v === "string") {
    const s = v.trim();
    if (s === "") return errTypeMismatch("Empty string is not a number");
    try {
      return toDec(s);
    } catch {
      return errTypeMismatch(`Not a number: ${v}`);
    }
  }
  // null
  return errTypeMismatch("null is not a number");
}

/** Coerce a value to a JS number, or return an error cell. */
export function asNumber(v: CellValue): number | ErrorCell {
  const d = asDec(v);
  if (isError(d)) return d;
  return decToNumber(d);
}

/** Coerce any non-error value to a display string. */
export function asString(v: CellValue): string | ErrorCell {
  if (isError(v)) return v;
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  return v;
}

/** Truthiness used by if/and/or and logical ops. */
export function truthy(v: CellValue): boolean | ErrorCell {
  if (isError(v)) return v;
  if (v === null) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") return v.length > 0;
  return false;
}

/** Emptiness for the `empty()` function. */
export function isEmptyValue(v: CellValue): boolean {
  if (v === null) return true;
  if (typeof v === "string") return v.trim() === "";
  return false;
}

/** Parse an ISO-8601 date string into epoch ms, or an error cell. */
export function asDateMs(v: CellValue): number | ErrorCell {
  if (isError(v)) return v;
  if (v === null) return errDateInvalid("null is not a date");
  if (typeof v === "number") {
    // treat as epoch ms
    if (!Number.isFinite(v)) return errDateInvalid();
    return v;
  }
  if (typeof v === "string") {
    const ms = Date.parse(v);
    if (Number.isNaN(ms)) return errDateInvalid(`Invalid date: ${v}`);
    return ms;
  }
  return errDateInvalid();
}

/** Format epoch ms as an ISO-8601 UTC string. */
export function msToIso(ms: number): string {
  return new Date(ms).toISOString();
}
