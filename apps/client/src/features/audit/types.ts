/**
 * Client data shapes for the audit-log feature.
 *
 * These mirror the interface contract in docs/reimpl/audit-spec.md §4. They are
 * our own model names; the wire fields (event, resourceType, cursor, …) match the
 * existing server exactly and must not drift.
 */

export interface IAuditActor {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface IAuditResource {
  id: string;
  name: string;
  slug?: string;
  slugId?: string;
}

export interface IAuditChanges {
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface IAuditLog {
  id: string;
  workspaceId: string;
  actorId?: string;
  actorType: string;
  event: string;
  resourceType: string;
  resourceId?: string;
  spaceId?: string;
  changes?: IAuditChanges;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
  /** Present only when the actor id resolves to a user (spec §4.1). */
  actor?: IAuditActor;
  /** Present only when the resource id / metadata resolves to a summary. */
  resource?: IAuditResource;
}

/**
 * Wire params sent to `POST /audit` (spec §3.1 / §4.2).
 * All optional; the service supplies the default page size.
 */
export interface IAuditListParams {
  event?: string;
  resourceType?: string;
  actorId?: string;
  spaceId?: string;
  startDate?: string;
  endDate?: string;
  cursor?: string;
  beforeCursor?: string;
  limit?: number;
}

/**
 * UI-side facet selection. Our toolbar exposes several facets (event, plus a
 * client-side date range) rather than a single event dropdown — see the module
 * README notes on differentiation. Every facet here maps 1:1 onto an existing
 * `POST /audit` request field, so no new server surface is required.
 */
export interface IAuditFacetFilter {
  event?: string;
  actorId?: string;
  spaceId?: string;
  resourceType?: string;
  startDate?: string;
  endDate?: string;
}

export interface IAuditRetention {
  retentionDays: number;
}

export interface IUpdateAuditRetention {
  auditRetentionDays: number;
}

export type RetentionUnit = "days" | "months" | "years";
