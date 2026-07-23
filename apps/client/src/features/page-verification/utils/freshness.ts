import {
  PageVerificationInfo,
  VerificationListItem,
} from "@/features/page-verification/types";

/**
 * Freshness / trust-clock helpers (our differentiation, computed purely
 * client-side). We generalise Guru's "trust with an expiry clock" and borrow
 * MediaWiki FlaggedRevs' revision-awareness in an approximate, client-only
 * form: we compare the page's own `updatedAt` against `verifiedAt` to surface
 * an "edited since verified" drift signal without needing exact revision data.
 */

export type TrustBucket =
  | "fresh" // verified/approved and not near expiry
  | "expiring-soon" // verified but the clock is nearly up
  | "stale" // review needed / expired
  | "edited-since" // verified, but the page changed afterwards
  | "in-progress" // draft / in_approval
  | "obsolete"
  | "none";

export interface Freshness {
  /** 0..1 of the verification window elapsed (null when indefinite/no clock). */
  elapsedRatio: number | null;
  /** Whole days until expiry (negative when past, null when no expiry). */
  daysRemaining: number | null;
  isExpired: boolean;
}

/** Days between two instants, rounded toward zero, using local midnight. */
function wholeDaysBetween(from: Date, to: Date): number {
  const ms = to.getTime() - from.getTime();
  return Math.trunc(ms / (1000 * 60 * 60 * 24));
}

export function computeFreshness(
  info: Pick<PageVerificationInfo, "verifiedAt" | "expiresAt" | "status">,
  now: Date = new Date(),
): Freshness {
  if (!info.expiresAt) {
    return { elapsedRatio: null, daysRemaining: null, isExpired: false };
  }
  const expires = new Date(info.expiresAt);
  const daysRemaining = wholeDaysBetween(now, expires);
  const isExpired = expires.getTime() <= now.getTime();

  let elapsedRatio: number | null = null;
  if (info.verifiedAt) {
    const start = new Date(info.verifiedAt).getTime();
    const span = expires.getTime() - start;
    if (span > 0) {
      elapsedRatio = Math.min(
        1,
        Math.max(0, (now.getTime() - start) / span),
      );
    }
  }
  return { elapsedRatio, daysRemaining, isExpired };
}

/**
 * Approximate "verified, then edited" detection: true when the page was
 * touched after it was last verified. Exact change-counts are deferred — see
 * the TODO(cleanroom) in drift-banner.tsx.
 */
export function isEditedSinceVerified(
  verifiedAt: string | null | undefined,
  pageUpdatedAt: string | Date | null | undefined,
): boolean {
  if (!verifiedAt || !pageUpdatedAt) return false;
  return new Date(pageUpdatedAt).getTime() > new Date(verifiedAt).getTime();
}

/** Threshold (fraction of window elapsed) at which we warn "expiring soon". */
export const EXPIRING_SOON_RATIO = 0.8;

/**
 * Bucket a tracked-page list row for the Trust overview. Uses only fields
 * present on the list item, so it works without a page-content fetch.
 */
export function bucketListItem(
  item: VerificationListItem,
  now: Date = new Date(),
): TrustBucket {
  const status = item.status ?? "draft";
  switch (status) {
    case "obsolete":
      return "obsolete";
    case "draft":
    case "in_approval":
      return "in-progress";
    case "expired":
    case "expiring":
      return "stale";
    case "verified":
    case "approved": {
      if (item.expiresAt) {
        const f = computeFreshness(
          { verifiedAt: item.verifiedAt, expiresAt: item.expiresAt, status },
          now,
        );
        if (f.isExpired) return "stale";
        if (f.elapsedRatio !== null && f.elapsedRatio >= EXPIRING_SOON_RATIO) {
          return "expiring-soon";
        }
      }
      return "fresh";
    }
    default:
      return "none";
  }
}
