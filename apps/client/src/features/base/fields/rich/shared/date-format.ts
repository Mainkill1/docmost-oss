/**
 * Date formatting for the `date` field (Unit F2).
 *
 * Cells store ISO-8601 UTC strings (per the wire contract). Rendering honors
 * `dateFormat` (a token string), `timeFormat` (12h/24h) and `includeTime`.
 * A small token formatter is used (no heavy date lib): YYYY MM DD D MMM MMMM,
 * and HH mm hh A for time. Values are shown in the viewer's local timezone.
 */

import type { IBaseTypeOptions } from "@/features/base/types/base.types";

export const DATE_FORMAT_PRESETS: { value: string; label: string }[] = [
  { value: "YYYY-MM-DD", label: "2026-07-23" },
  { value: "MM/DD/YYYY", label: "07/23/2026" },
  { value: "DD/MM/YYYY", label: "23/07/2026" },
  { value: "MMM D, YYYY", label: "Jul 23, 2026" },
  { value: "MMMM D, YYYY", label: "July 23, 2026" },
];

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Parse a stored cell into a Date, or null when empty/invalid. */
export function parseCellDate(value: unknown): Date | null {
  if (value == null || value === "") return null;
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format the DATE part of `d` per a token string. */
function formatDatePart(d: Date, fmt: string): string {
  const year = d.getFullYear();
  const month = d.getMonth();
  const day = d.getDate();
  // Order matters: longest tokens first.
  return fmt
    .replace(/YYYY/g, String(year))
    .replace(/MMMM/g, MONTHS_LONG[month])
    .replace(/MMM/g, MONTHS_SHORT[month])
    .replace(/MM/g, pad2(month + 1))
    .replace(/DD/g, pad2(day))
    .replace(/\bD\b/g, String(day));
}

/** Format the TIME part of `d` per timeFormat. */
function formatTimePart(d: Date, timeFormat: "12h" | "24h"): string {
  const h24 = d.getHours();
  const m = pad2(d.getMinutes());
  if (timeFormat === "24h") return `${pad2(h24)}:${m}`;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m} ${ampm}`;
}

/** Render a stored date cell for display, or "" when empty/invalid. */
export function formatDateCell(
  value: unknown,
  typeOptions: IBaseTypeOptions | null | undefined,
): string {
  const d = parseCellDate(value);
  if (!d) return "";
  const to = typeOptions ?? {};
  const datePart = formatDatePart(d, to.dateFormat || "YYYY-MM-DD");
  if (to.includeTime) {
    return `${datePart} ${formatTimePart(d, to.timeFormat === "24h" ? "24h" : "12h")}`;
  }
  return datePart;
}

// ---------------------------------------------------------------------------
// <input type="date"|"datetime-local"> <-> ISO conversions (local time)
// ---------------------------------------------------------------------------

/** ISO string -> value for a native date / datetime-local input (local time). */
export function isoToInputValue(value: unknown, includeTime: boolean): string {
  const d = parseCellDate(value);
  if (!d) return "";
  const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  if (!includeTime) return date;
  return `${date}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Native input value (local) -> ISO-8601 UTC string, or null when cleared. */
export function inputValueToIso(input: string): string | null {
  if (!input) return null;
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
