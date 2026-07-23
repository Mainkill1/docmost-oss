import { IPagination } from "@/lib/types.ts";

/**
 * page-verification — clean-room, self-contained data model.
 *
 * The string literals in the unions below (and the interface field names) ARE
 * the server JSON contract: they must line up with the existing endpoints
 * byte-for-byte. Everything else here — declaration order, grouping, and this
 * documentation — is ours and carries no meaning to the server.
 */

// ===========================================================================
// 1. People shapes
//    Reused wherever a record needs to point at a user.
// ===========================================================================

/** Slim user stub carried inline on verification records. */
export interface VerificationUserRef {
  id: string;
  name: string;
  avatarUrl: string;
}

/** A reviewer on the hook for keeping a page correct (carries an email). */
export interface Verifier {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
}

/** What the current viewer is allowed to do; computed server-side, read-only. */
export interface VerificationPermissions {
  canManage: boolean;
  canVerify: boolean;
  canSubmitForApproval: boolean;
  canMarkObsolete: boolean;
}

// ===========================================================================
// 2. Wire enumerations
//    The string members are the contract; only their listing order is ours.
// ===========================================================================

/** Which workflow governs a page: a formal sign-off, or timed re-checks. */
export type VerificationType = "qms" | "expiring";

/** Every state a tracked page can report back. */
export type VerificationStatus =
  | "none"
  | "draft"
  | "in_approval"
  | "approved"
  | "obsolete"
  | "verified"
  | "expiring"
  | "expired";

/** How a recurring page decides when its next check falls due. */
export type ExpiryMode = "indefinite" | "period" | "fixed";

/** Granularity of a recurring period. */
export type PeriodUnit = "day" | "week" | "month" | "year";

/**
 * Render order for the period-unit dropdown. Kept ascending on purpose so the
 * UI reads day → year; do not reshuffle without checking the picker.
 */
export const PERIOD_UNITS: PeriodUnit[] = ["day", "week", "month", "year"];

// ===========================================================================
// 3. Read model — POST /pages/verification-info
// ===========================================================================

export interface PageVerificationInfo {
  // identity
  id?: string | null;
  pageId?: string | null;

  // current state
  status: VerificationStatus;

  // schedule configuration
  type?: VerificationType | null;
  mode?: ExpiryMode | null;
  periodAmount?: number | null;
  periodUnit?: PeriodUnit | null;
  expiresAt?: string | null;

  // last successful verification / approval
  verifiedAt?: string | null;
  verifiedBy?: VerificationUserRef | null;

  // approval-request trail
  requestedAt?: string | null;
  requestedBy?: VerificationUserRef | null;
  rejectedAt?: string | null;
  rejectedBy?: VerificationUserRef | null;
  rejectionComment?: string | null;

  // assigned people + viewer capabilities
  verifiers?: Verifier[];
  permissions: VerificationPermissions;
}

// ===========================================================================
// 4. List model — POST /pages/verifications (cursor-paginated)
// ===========================================================================

export interface VerificationListItem {
  // record + location
  id: string;
  pageId: string;
  spaceId: string;

  // schedule snapshot
  type: VerificationType;
  status: VerificationStatus | null;
  mode: ExpiryMode | null;
  periodAmount: number | null;
  periodUnit: PeriodUnit | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  createdAt: string;

  // page display fields
  pageTitle: string | null;
  pageSlugId: string;
  pageIcon: string | null;

  // space display fields
  spaceName: string;
  spaceSlug: string;

  // assigned people
  verifiers: VerificationUserRef[];
}

export interface VerificationListParams {
  // filters
  spaceIds?: string[];
  verifierId?: string;
  type?: VerificationType;
  query?: string;
  // paging
  cursor?: string;
  beforeCursor?: string;
  limit?: number;
}

export type VerificationListPage = IPagination<VerificationListItem>;

// ===========================================================================
// 5. Write payloads — the POST bodies for the mutation endpoints
// ===========================================================================

export interface CreateVerificationPayload {
  pageId: string;
  type: VerificationType;
  verifierIds: string[];
  mode?: ExpiryMode;
  periodAmount?: number;
  periodUnit?: PeriodUnit;
  fixedExpiresAt?: string;
}

export interface UpdateVerificationPayload {
  pageId: string;
  verifierIds?: string[];
  mode?: ExpiryMode;
  periodAmount?: number;
  periodUnit?: PeriodUnit;
  fixedExpiresAt?: string;
}

export interface RejectApprovalPayload {
  pageId: string;
  comment?: string;
}

// ===========================================================================
// 6. Client-only view models (never sent over the wire)
// ===========================================================================

/**
 * In-progress editor state for the expiration control. Deliberately decoupled
 * from the write payload so the form can hold a partial or not-yet-valid draft.
 */
export interface ExpirationDraft {
  mode: ExpiryMode;
  periodAmount: number;
  periodUnit: PeriodUnit;
  /** ISO date-only string (yyyy-mm-dd) when mode is "fixed"; otherwise null. */
  fixedExpiresAt: string | null;
}
