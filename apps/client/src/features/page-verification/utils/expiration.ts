import {
  ExpirationDraft,
  ExpiryMode,
  PageVerificationInfo,
  PeriodUnit,
} from "@/features/page-verification/types";

/** Per-unit limits and the day-count used for next-due previews. */
export const PERIOD_LIMITS: Record<
  PeriodUnit,
  { min: number; max: number; daysPer: number }
> = {
  day: { min: 1, max: 3650, daysPer: 1 },
  week: { min: 1, max: 520, daysPer: 7 },
  month: { min: 1, max: 120, daysPer: 30 },
  year: { min: 1, max: 20, daysPer: 365 },
};

export const MAX_VERIFIERS = 5;

export function isPeriodAmountValid(amount: number, unit: PeriodUnit): boolean {
  const { min, max } = PERIOD_LIMITS[unit];
  return Number.isInteger(amount) && amount >= min && amount <= max;
}

/** Clamp an amount down to a unit's max (used when switching units). */
export function clampAmountToUnit(amount: number, unit: PeriodUnit): number {
  const { min, max } = PERIOD_LIMITS[unit];
  if (!Number.isFinite(amount)) return min;
  return Math.min(Math.max(Math.round(amount), min), max);
}

/** Next-due date from a base date using the period's day-count. */
export function computeNextDue(
  base: Date,
  amount: number,
  unit: PeriodUnit,
): Date {
  const days = amount * PERIOD_LIMITS[unit].daysPer;
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

/** Tomorrow at local midnight — the minimum selectable fixed date. */
export function minFixedDate(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d;
}

/** Same as {@link minFixedDate} but as a local `yyyy-MM-dd` string. */
export function minFixedDateStr(now: Date = new Date()): string {
  const d = minFixedDate(now);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Whether a stored fixed expiry has already passed. */
export function isFixedDatePassed(
  info: Pick<PageVerificationInfo, "mode" | "expiresAt">,
  now: Date = new Date(),
): boolean {
  if (info.mode !== "fixed" || !info.expiresAt) return false;
  return new Date(info.expiresAt).getTime() <= now.getTime();
}

/** Validate a full expiration draft for submit/save enablement. */
export function isExpirationDraftValid(draft: ExpirationDraft): boolean {
  switch (draft.mode) {
    case "indefinite":
      return true;
    case "period":
      return isPeriodAmountValid(draft.periodAmount, draft.periodUnit);
    case "fixed": {
      if (!draft.fixedExpiresAt) return false;
      // Compare as local date-only strings (yyyy-MM-dd) to avoid TZ drift.
      return draft.fixedExpiresAt.slice(0, 10) >= minFixedDateStr();
    }
    default:
      return false;
  }
}

/** Convert a validated draft into the subset of a wire payload it controls. */
export function draftToPayload(draft: ExpirationDraft): {
  mode: ExpiryMode;
  periodAmount?: number;
  periodUnit?: PeriodUnit;
  fixedExpiresAt?: string;
} {
  if (draft.mode === "period") {
    return {
      mode: "period",
      periodAmount: draft.periodAmount,
      periodUnit: draft.periodUnit,
    };
  }
  if (draft.mode === "fixed") {
    return {
      mode: "fixed",
      fixedExpiresAt: draft.fixedExpiresAt
        ? new Date(draft.fixedExpiresAt).toISOString()
        : undefined,
    };
  }
  return { mode: "indefinite" };
}

/** Build an editable draft from a stored info record (Manage flow). */
export function draftFromInfo(info: PageVerificationInfo): ExpirationDraft {
  return {
    mode: info.mode ?? "period",
    periodAmount: info.periodAmount ?? 30,
    periodUnit: info.periodUnit ?? "day",
    fixedExpiresAt:
      info.mode === "fixed" && info.expiresAt
        ? new Date(info.expiresAt).toISOString().slice(0, 10)
        : null,
  };
}

/** Structural equality between two drafts (for "Save appears on change"). */
export function draftsEqual(a: ExpirationDraft, b: ExpirationDraft): boolean {
  if (a.mode !== b.mode) return false;
  if (a.mode === "period") {
    return a.periodAmount === b.periodAmount && a.periodUnit === b.periodUnit;
  }
  if (a.mode === "fixed") {
    return a.fixedExpiresAt === b.fixedExpiresAt;
  }
  return true;
}

export const DEFAULT_DRAFT: ExpirationDraft = {
  mode: "period",
  periodAmount: 30,
  periodUnit: "day",
  fixedExpiresAt: null,
};
