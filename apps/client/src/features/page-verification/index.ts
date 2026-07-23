/**
 * page-verification — public API.
 *
 * Everything the rest of the client should import lives here. Integration
 * (mounting these into the page header, the page action menu, and workspace
 * settings routes) is a separate step and deliberately not done inside this
 * module.
 */

// ---- Components -----------------------------------------------------------

/** Page-header indicator; renders/hides per state and opens the modal. */
export { VerificationBadge } from "@/features/page-verification/components/verification-badge";

/** Page action-menu entry ("Add/Edit verification"). */
export { VerificationMenuItem } from "@/features/page-verification/components/verification-menu-item";

/** The single setup/manage modal (usually opened via the badge or menu item). */
export { VerificationModal } from "@/features/page-verification/components/verification-modal";

/** Workspace-settings "Verified pages" list screen. */
export { VerifiedPagesList } from "@/features/page-verification/components/verified-pages-list";

/** A reusable colored status badge (e.g. for a base column or search chip). */
export { VerificationStatusBadge } from "@/features/page-verification/components/status-badge";

// ---- Hooks ----------------------------------------------------------------

export {
  useVerificationInfo,
  useVerificationList,
  useCreateVerification,
  useUpdateVerification,
  useDeleteVerification,
  useVerifyPage,
  useSubmitForApproval,
  useRejectApproval,
  useMarkObsolete,
  verificationKeys,
} from "@/features/page-verification/queries/page-verification-query";

export { useVerificationFeature } from "@/features/page-verification/hooks/use-verification-feature";

// ---- Pure helpers (safe for consumers elsewhere) --------------------------

export {
  getStatusMeta,
  isTrustedStatus,
  needsAttention,
} from "@/features/page-verification/utils/status-meta";

export {
  computeFreshness,
  isEditedSinceVerified,
  bucketListItem,
} from "@/features/page-verification/utils/freshness";

// ---- Types ----------------------------------------------------------------

export type {
  VerificationStatus,
  VerificationType,
  ExpiryMode,
  PeriodUnit,
  Verifier,
  VerificationUserRef,
  VerificationPermissions,
  PageVerificationInfo,
  CreateVerificationPayload,
  UpdateVerificationPayload,
  RejectApprovalPayload,
  VerificationListItem,
  VerificationListParams,
  VerificationListPage,
} from "@/features/page-verification/types";
