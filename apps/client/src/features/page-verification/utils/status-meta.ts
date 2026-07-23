import { VerificationStatus } from "@/features/page-verification/types";

/**
 * Presentation metadata for a verification status. `labelKey` is an i18n key
 * (translate with `t(labelKey)` at the call site); `header` is the Mantine
 * color family used by the page-header indicator; `badge` is the (different)
 * color family used by the workspace settings status badge.
 */
export interface StatusMeta {
  labelKey: string;
  /** Header/indicator color family (blue/orange/red/gray). */
  header: "blue" | "orange" | "red" | "gray";
  /** Settings-table badge color family (green/orange/blue/red/gray). */
  badge: "green" | "orange" | "blue" | "red" | "gray";
}

const STATUS_META: Record<VerificationStatus, StatusMeta> = {
  verified: { labelKey: "Verified", header: "blue", badge: "green" },
  approved: { labelKey: "Approved", header: "blue", badge: "green" },
  expiring: { labelKey: "Review due", header: "orange", badge: "orange" },
  in_approval: { labelKey: "In review", header: "orange", badge: "blue" },
  expired: { labelKey: "Out of date", header: "red", badge: "red" },
  draft: { labelKey: "Draft", header: "gray", badge: "gray" },
  obsolete: { labelKey: "Obsolete", header: "gray", badge: "red" },
  none: { labelKey: "", header: "gray", badge: "gray" },
};

export function getStatusMeta(status: VerificationStatus): StatusMeta {
  return STATUS_META[status] ?? STATUS_META.none;
}

/** True when the status represents a "trusted / fresh" state. */
export function isTrustedStatus(status: VerificationStatus): boolean {
  return status === "verified" || status === "approved";
}

/** True when the status represents an actionable/attention state. */
export function needsAttention(status: VerificationStatus): boolean {
  return status === "expiring" || status === "expired";
}
