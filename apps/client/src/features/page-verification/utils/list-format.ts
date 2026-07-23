import i18n from "@/i18n.ts";
import { formatLocalized, getDateFnsLocale } from "@/lib/date-locale.ts";
import { VerificationListItem } from "@/features/page-verification/types";

/**
 * "Verified until" column value for the tracked-pages table.
 *
 * - Approval (qms) pages: "Indefinitely" once approved, otherwise "—".
 * - Recurring (expiring) pages: "Indefinitely" when there is no expiry,
 *   "Expired" when past, else the formatted expiry date.
 */
export function formatVerifiedUntil(
  item: VerificationListItem,
  now: Date = new Date(),
): string {
  const dash = "—";
  if (item.type === "qms") {
    return item.status === "approved" ? i18n.t("No expiry") : dash;
  }

  // recurring
  if (!item.expiresAt) return i18n.t("No expiry");
  const expires = new Date(item.expiresAt);
  if (expires.getTime() <= now.getTime()) return i18n.t("Lapsed");

  const locale = getDateFnsLocale();
  return formatLocalized(expires, "MMM dd, yyyy", "PP", locale);
}

/** Long human date (e.g. for "Verified until <long date>" tooltips). */
export function formatLongDate(iso: string): string {
  const locale = getDateFnsLocale();
  return formatLocalized(new Date(iso), "MMMM dd, yyyy", "PPP", locale);
}

/** Short human date. */
export function formatShortDate(iso: string): string {
  const locale = getDateFnsLocale();
  return formatLocalized(new Date(iso), "MMM dd, yyyy", "PP", locale);
}
