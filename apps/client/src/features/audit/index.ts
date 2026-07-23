/**
 * Public API for the audit-log feature.
 *
 * Self-contained module: the settings route and nav integration (a later step)
 * should consume only what is exported here — primarily the lazy-loadable
 * `AuditLogPage` and the `useAuditFeatureEnabled` gate.
 */

// Page (default export re-exported as a named symbol for lazy mounting).
export { default as AuditLogPage } from "@/features/audit/components/audit-log-page.tsx";

// Feature gate for the settings nav item.
export { useAuditFeatureEnabled } from "@/features/audit/hooks/use-audit-feature.ts";

// Data-layer hooks.
export {
  useAuditLogsQuery,
  useAuditRetentionQuery,
  useUpdateAuditRetentionMutation,
  auditKeys,
} from "@/features/audit/queries/use-audit-queries.ts";

// Service functions and the client page size.
export {
  getAuditLogs,
  getAuditRetention,
  updateAuditRetention,
  AUDIT_PAGE_SIZE,
} from "@/features/audit/api/audit-service.ts";

// Event catalogue helpers.
export {
  EVENT_LABELS,
  FILTER_GROUPS,
  getEventLabel,
  type AuditEventGroup,
} from "@/features/audit/data/audit-events.ts";

// Retention conversion helpers.
export {
  daysToAmountUnit,
  amountUnitToDays,
  DEFAULT_RETENTION_DAYS,
  RETENTION_UNITS,
} from "@/features/audit/utils/retention.ts";

// Entry helpers (expandability, resource linking, change flattening).
export {
  computeChangeEntries,
  isAuditEntryExpandable,
  getAuditResourceLink,
  hasMetadata,
  type AuditChangeEntry,
} from "@/features/audit/utils/audit-entry.ts";

export { formatAuditValue } from "@/features/audit/utils/format-value.ts";

// Types.
export type {
  IAuditLog,
  IAuditActor,
  IAuditResource,
  IAuditChanges,
  IAuditListParams,
  IAuditFacetFilter,
  IAuditRetention,
  IUpdateAuditRetention,
  RetentionUnit,
} from "@/features/audit/types.ts";
