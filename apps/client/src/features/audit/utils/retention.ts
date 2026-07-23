import { RetentionUnit } from "@/features/audit/types.ts";

/** Retention default assumed whenever a stored value is unavailable (spec §2.6). */
export const DEFAULT_RETENTION_DAYS = 365;

export const RETENTION_UNITS: RetentionUnit[] = ["days", "months", "years"];

/**
 * Server stores retention as an integer number of days. For display we pick the
 * friendliest whole unit (spec §2.6):
 *   - whole multiple of 365 and ≥365 → years
 *   - else whole multiple of 30 and ≥30 → months
 *   - otherwise → days
 */
export function daysToAmountUnit(days: number): {
  amount: number;
  unit: RetentionUnit;
} {
  const d =
    Number.isFinite(days) && days > 0 ? Math.floor(days) : DEFAULT_RETENTION_DAYS;

  if (d >= 365 && d % 365 === 0) {
    return { amount: d / 365, unit: "years" };
  }
  if (d >= 30 && d % 30 === 0) {
    return { amount: d / 30, unit: "months" };
  }
  return { amount: d, unit: "days" };
}

/**
 * Convert an amount + unit back to a day count for the wire (spec §2.6). The
 * amount is clamped to a minimum of 1; a non-numeric amount falls back to 1.
 */
export function amountUnitToDays(amount: number, unit: RetentionUnit): number {
  const a = Number.isFinite(amount) ? Math.max(1, Math.floor(amount)) : 1;
  switch (unit) {
    case "years":
      return a * 365;
    case "months":
      return a * 30;
    default:
      return a;
  }
}
