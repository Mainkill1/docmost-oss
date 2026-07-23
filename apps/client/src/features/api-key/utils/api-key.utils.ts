import { addDays, differenceInCalendarDays, endOfDay, isPast } from "date-fns";
import type { Locale } from "date-fns";
import { TFunction } from "i18next";
import { formatLocalized } from "@/lib/date-locale.ts";
import {
  ApiKeyScope,
  MAX_API_KEY_LIFETIME_DAYS,
  READ_ONLY_SCOPES,
} from "@/features/api-key/types/api-key.types.ts";

/** Preset identifiers for the create-modal expiration select. */
export type ExpiryPresetValue = "30" | "60" | "90" | "365" | "custom" | "none";

/** Default preset selected when the create modal opens. */
export const DEFAULT_EXPIRY_PRESET: ExpiryPresetValue = "30";

const NUMERIC_PRESET_DAYS: Record<string, number> = {
  "30": 30,
  "60": 60,
  "90": 90,
  "365": 365,
};

/** Formats an ISO timestamp (or Date) as a localized date-only string. */
export function formatKeyDate(value: string | Date, locale?: Locale): string {
  return formatLocalized(value, "MMM d, yyyy", "PP", locale);
}

/**
 * Builds the data for the expiration `<Select>`. Each dated preset's label
 * resolves its absolute date relative to *now* (e.g. "30 days (Feb 22, 2026)")
 * so the user sees exactly when a key will die before they commit.
 */
export function buildExpiryPresetData(
  t: TFunction,
  locale?: Locale,
): { value: ExpiryPresetValue; label: string }[] {
  const now = new Date();
  const dated = (days: number) =>
    `${t("{{count}} days", { count: days })} (${formatKeyDate(
      addDays(now, days),
      locale,
    )})`;

  return [
    { value: "30", label: dated(30) },
    { value: "60", label: dated(60) },
    { value: "90", label: dated(90) },
    { value: "365", label: dated(365) },
    { value: "custom", label: t("Custom") },
    { value: "none", label: t("No expiration") },
  ];
}

/**
 * Resolves the effective `expiresAt` value to send to the server.
 *
 * - Numeric preset → `now + N days` as an ISO string.
 * - "No expiration" → `undefined` (the field is omitted entirely — never "").
 * - "Custom" → end-of-day of the picked date, so picking *today* still lands
 *   in the future and passes the server's "must be in the future" check.
 */
export function resolveExpiresAt(
  preset: ExpiryPresetValue,
  customDate?: string | Date | null,
): string | undefined {
  if (preset === "none") return undefined;
  if (preset === "custom") {
    if (!customDate) return undefined;
    return endOfDay(new Date(customDate)).toISOString();
  }
  const days = NUMERIC_PRESET_DAYS[preset];
  if (!days) return undefined;
  return addDays(new Date(), days).toISOString();
}

/** Earliest date the custom picker allows (today), as `yyyy-MM-dd`. */
export function customExpiryMinDate(): string {
  return formatLocalized(new Date(), "yyyy-MM-dd", "yyyy-MM-dd");
}

/** Latest date the custom picker allows (client lifetime ceiling). */
export function customExpiryMaxDate(): string {
  return formatLocalized(
    addDays(new Date(), MAX_API_KEY_LIFETIME_DAYS),
    "yyyy-MM-dd",
    "yyyy-MM-dd",
  );
}

/** How a key's expiration should render in the table. */
export type ExpiryTone = "neutral" | "warning" | "expired" | "never";

export interface ExpiryDisplay {
  label: string;
  tone: ExpiryTone;
  /** Days until expiry (negative if past); null when non-expiring. */
  daysLeft: number | null;
}

/**
 * Derives the display for an `expiresAt` value: "Never" when null, "Expired"
 * when past, otherwise the localized date — flagged `warning` when it falls
 * inside the next 7 days so soon-to-die keys stand out. This "expiry health"
 * cue is a client-side legibility touch beyond the bare date the spec requires.
 */
export function describeExpiry(
  expiresAt: string | null,
  t: TFunction,
  locale?: Locale,
): ExpiryDisplay {
  if (!expiresAt) {
    return { label: t("Never"), tone: "never", daysLeft: null };
  }
  const date = new Date(expiresAt);
  if (isPast(date)) {
    return { label: t("Expired"), tone: "expired", daysLeft: 0 };
  }
  const daysLeft = differenceInCalendarDays(date, new Date());
  return {
    label: formatKeyDate(date, locale),
    tone: daysLeft <= 7 ? "warning" : "neutral",
    daysLeft,
  };
}

/** "Never" when the key has never authenticated a request, else the date. */
export function describeLastUsed(
  lastUsedAt: string | null,
  t: TFunction,
  locale?: Locale,
): string {
  return lastUsedAt ? formatKeyDate(lastUsedAt, locale) : t("Never");
}

/** Splits a `"resource:action"` scope into its two axes. */
export function parseScope(scope: string): { resource: string; action: string } {
  const [resource, action = ""] = scope.split(":");
  return { resource, action };
}

/**
 * Groups scopes by resource → actions, e.g.
 * `{ wiki: ["read", "write"], files: ["read"] }`. This is the client-side
 * seed of our two-axis (capability × resource) scope legibility — we render
 * the flat server strings as a readable capability matrix.
 */
export function groupScopesByResource(scopes: string[]): Record<string, string[]> {
  return scopes.reduce<Record<string, string[]>>((acc, scope) => {
    const { resource, action } = parseScope(scope);
    (acc[resource] ??= []).push(action);
    return acc;
  }, {});
}

/** True when every scope is a read capability (no write/delete verbs). */
export function isReadOnly(scopes: string[]): boolean {
  if (!scopes?.length) return false;
  return scopes.every((s) => parseScope(s).action === "read");
}

/** Access levels the create flow offers, mapped to concrete scope sets. */
export type AccessLevel = "full" | "read-only";

/**
 * Translates the chosen access level into a `scopes` array for the create
 * request. "Full access" sends `undefined` so the server applies its default
 * (all scopes); "Read-only" sends the explicit read subset — an opt-in safety
 * rail that needs no server change because the create endpoint already accepts
 * an arbitrary subset of the known scopes.
 */
export function scopesForAccessLevel(
  level: AccessLevel,
): ApiKeyScope[] | undefined {
  return level === "read-only" ? [...READ_ONLY_SCOPES] : undefined;
}
