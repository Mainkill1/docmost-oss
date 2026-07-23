/**
 * Static catalogue mapping raw event keys to human labels, plus the curated,
 * category-grouped subset offered as filter options (spec §2.9).
 *
 * Labels are English source phrases; they are passed through the i18n `t()`
 * layer at render time, so `t(getEventLabel(key))` is the display value. An
 * unmapped key falls back to the raw key itself.
 */

export const EVENT_LABELS: Record<string, string> = {
  // Workspace
  "workspace.created": "Workspace set up",
  "workspace.updated": "Workspace settings changed",
  "workspace.invite_created": "Invitation sent",
  "workspace.invite_revoked": "Invitation withdrawn",
  "workspace.invite_resent": "Invitation sent again",

  // User
  "user.login": "Signed in",
  "user.logout": "Signed out",
  "user.created": "Account added",
  "user.updated": "Account details edited",
  "user.deleted": "Account removed",
  "user.deactivated": "Account suspended",
  "user.activated": "Account reinstated",
  "user.role_changed": "Member role reassigned",
  "user.password_changed": "Password updated",
  "user.password_reset": "Password reset performed",
  "user.mfa_enabled": "Two-factor turned on",
  "user.mfa_disabled": "Two-factor turned off",
  "user.mfa_backup_code_generated": "Two-factor backup codes generated",

  // Space
  "space.created": "Space added",
  "space.updated": "Space settings changed",
  "space.deleted": "Space removed",
  "space.member_added": "Member added to a space",
  "space.member_removed": "Member dropped from a space",
  "space.member_role_changed": "Updated a member's role in a space",
  "space.exported": "Space contents exported",

  // Group
  "group.created": "Group added",
  "group.updated": "Group details edited",
  "group.deleted": "Group removed",
  "group.member_added": "Member added to a group",
  "group.member_removed": "Member taken out of a group",

  // Comment
  "comment.deleted": "Comment removed",

  // Page
  "page.trashed": "Page moved to trash",
  "page.deleted": "Page permanently deleted",
  "page.restored": "Page recovered",
  "page.imported": "Page brought in",
  "page.exported": "Page sent out",
  "page.restricted": "Page access locked down",
  "page.restriction_removed": "Page access restrictions lifted",
  "page.permission_added": "Page permission granted",
  "page.permission_removed": "Page permission revoked",
  "page.verification_created": "Page verification set up",
  "page.verification_updated": "Page verification adjusted",
  "page.verification_removed": "Page verification cleared",
  "page.verified": "Page marked as verified",
  "page.approval_requested": "Page approval requested",
  "page.approval_rejected": "Page approval declined",
  "page.marked_obsolete": "Page flagged as outdated",

  // Share
  "share.created": "Share link generated",
  "share.deleted": "Share link revoked",

  // SSO
  "sso.provider_created": "SSO provider added",
  "sso.provider_updated": "SSO provider reconfigured",
  "sso.provider_deleted": "SSO provider removed",

  // API key
  "api_key.created": "API key issued",
  "api_key.updated": "API key modified",
  "api_key.deleted": "API key revoked",

  // SCIM token
  "scim_token.created": "SCIM token issued",
  "scim_token.updated": "SCIM token modified",
  "scim_token.deleted": "SCIM token revoked",

  // License
  "license.activated": "License applied",
  "license.removed": "License cleared",
};

export interface AuditEventGroup {
  /** Category header shown in the grouped Select. */
  group: string;
  /** Raw event keys offered under this header. */
  events: string[];
}

/**
 * The filter dropdown's grouped options (spec §2.9). This is intentionally a
 * curated subset of EVENT_LABELS — some events are displayable in rows but not
 * offered as filters.
 */
export const FILTER_GROUPS: AuditEventGroup[] = [
  {
    group: "Workspace",
    events: [
      "workspace.updated",
      "workspace.invite_created",
      "workspace.invite_revoked",
    ],
  },
  {
    group: "User",
    events: [
      "user.login",
      "user.logout",
      "user.created",
      "user.deleted",
      "user.deactivated",
      "user.activated",
      "user.role_changed",
      "user.password_changed",
      "user.mfa_enabled",
      "user.mfa_disabled",
    ],
  },
  {
    group: "Space",
    events: [
      "space.created",
      "space.updated",
      "space.deleted",
      "space.member_added",
      "space.member_removed",
    ],
  },
  {
    group: "Group",
    events: [
      "group.created",
      "group.updated",
      "group.deleted",
      "group.member_added",
      "group.member_removed",
    ],
  },
  {
    group: "Comment",
    events: ["comment.deleted"],
  },
  {
    group: "Page",
    events: [
      "page.trashed",
      "page.deleted",
      "page.restored",
      "page.imported",
      "page.exported",
      "page.restricted",
      "page.restriction_removed",
      "page.permission_added",
      "page.permission_removed",
      "page.verification_created",
      "page.verification_updated",
      "page.verification_removed",
      "page.verified",
      "page.approval_requested",
      "page.approval_rejected",
      "page.marked_obsolete",
    ],
  },
  {
    group: "Share",
    events: ["share.created", "share.deleted"],
  },
  {
    group: "SSO",
    events: [
      "sso.provider_created",
      "sso.provider_updated",
      "sso.provider_deleted",
    ],
  },
  {
    group: "API key",
    events: ["api_key.created", "api_key.deleted"],
  },
  {
    group: "SCIM token",
    events: [
      "scim_token.created",
      "scim_token.updated",
      "scim_token.deleted",
    ],
  },
  {
    group: "License",
    events: ["license.activated", "license.removed"],
  },
];

/** Human label for a raw event key, falling back to the key itself. */
export function getEventLabel(event: string): string {
  return EVENT_LABELS[event] ?? event;
}
