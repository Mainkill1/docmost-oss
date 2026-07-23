# Audit Log — Behavior Specification

Clean-room, behavior-only spec. Describes WHAT the audit-log feature does and the interface contract between our client and our existing server. Contains no source code and no upstream file layout. A developer who has never seen the reference implementation should be able to build a compatible client from this document.

## 1. Purpose & User-Facing Behavior

The audit log is a workspace-owner-only administrative screen that displays a chronological, reverse-time-ordered record of security- and governance-relevant actions taken within the workspace (logins, user/role changes, space and group lifecycle, page lifecycle, share links, SSO/API-key/SCIM changes, license changes, etc.).

Core capabilities:

- **Browse events**: A paginated table of audit entries, newest first. Each entry shows who performed the action (the actor), a human-readable event label, the affected resource (linked where navigable), and the timestamp.
- **Filter by event type**: A single dropdown lets the owner narrow the list to one event type, grouped by category.
- **Inspect details**: Entries that carry field-level changes or extra metadata are expandable inline to reveal a before/after diff and/or a metadata key-value list.
- **Configure retention**: A settings popover lets the owner set how long audit entries are kept before automatic deletion, expressed as an amount plus a unit (days/months/years).

The feature is intended for self-hosted deployments and is gated behind an entitlement/feature flag (see §5). Non-owners never see the screen or its data.

## 2. UI/UX Flow

### 2.1 Entry point
Reached from the workspace settings navigation as an item labeled "Audit log" (history-style icon), routed at `/settings/audit`. The nav item is only present for owners, only when the audit feature flag is enabled, and only in the self-hosted environment.

### 2.2 Page layout
The page sets the browser title to `"Audit log - <App Name>"` and renders a settings-style page heading "Audit log". Below the heading is a toolbar row, then the log table, then pagination controls.

### 2.3 Owner guard
If the current user is not an owner, the page renders nothing (blank). This is a client-side short-circuit in addition to the server-side authorization.

### 2.4 Toolbar
| Control | Behavior |
|---|---|
| Event filter (Select) | Placeholder "Filter by event". Options are grouped (see §2.8). Clearable and searchable. Width ~220px. Changing it sets the active event filter and resets pagination to the first page. Clearing it returns to showing all events. |
| Settings button (gear icon) | Right-aligned icon button that toggles the retention settings popover. Tooltip "Audit settings". |

### 2.5 Retention settings popover
Opens from the gear button (anchored bottom-end, ~260px wide, with arrow). Contents:
- Title "Retention" and helper text: "Logs older than this period are automatically deleted."
- A numeric input (minimum 1, no spinner controls, width ~60px) for the retention amount.
- A unit Select with options "days", "months", "years".
- A "Cancel" button and a "Save" button (Save shows a loading state while the update request is in flight).

Popover behaviors:
- On open, the amount/unit fields are initialized from the current retention value (see conversion rules in §2.6).
- Cancel, or closing the popover without saving, resets the fields back to the current stored value and closes.
- Save: clamps the amount to a minimum of 1, converts amount+unit to a day count, and — only if the resulting day count differs from the currently stored value — sends an update request. Then closes the popover. On success a toast "Audit retention updated" appears; on error a red toast shows the server error message.

### 2.6 Retention amount/unit conversion (display logic)
Retention is stored server-side as an integer number of days. The client converts to/from a friendly amount+unit purely for display and input:
- days → unit: if days is a whole multiple of 365 and ≥365 → show as years (days/365); else if a whole multiple of 30 and ≥30 → show as months (days/30); otherwise → show as days.
- unit → days: years×365, months×30, days×1.
- Default when no stored value is available: 365 days (i.e. "1 year").

### 2.7 Log table
Columns: **Actor**, **Event**, **Resource**, **Date**.

| Column | Content |
|---|---|
| Actor | Avatar + actor display name + actor email. If there is no actor record, show an italic "System" label. |
| Event | Human-readable event label derived from the raw event key (see §2.9); falls back to the raw key if unmapped. |
| Resource | The affected resource's name, truncated to one line. Rendered as a link when the resource type is navigable (see §2.10); otherwise plain text. Em dash ("—") when there is no resource. |
| Date | Formatted timestamp, non-wrapping. |

Row states & interactions:
- **Expandable rows**: A row is expandable when the entry has field changes (before and/or after) or metadata. Expandable rows show a chevron (right when collapsed, down when expanded) in the Actor cell, and clicking the row toggles an inline detail panel spanning all columns. Non-expandable rows show no chevron and are not clickable.
- **Loading**: While loading, render ~8 skeleton placeholder rows (avatar circle + text lines).
- **Empty**: When not loading and there are no items, render an empty "no results" row spanning all 4 columns.
- The table scrolls horizontally within its own container below a minimum width (~700px); the page itself must not scroll horizontally.

### 2.8 Detail panel (expanded row)
Two optional sections shown side by side:
- **Changes** (heading "Changes"): computed from the union of keys present in `changes.before` and `changes.after`. For each key, show `key:` then the before value, an arrow, and the after value — omitting whichever side is absent. Skip the section entirely if the union of keys is empty.
- **Metadata** (heading "Metadata"): a `key: value` list of every entry in the metadata object. Skip if empty.

Value formatting for both sections: `null`/`undefined` → "—"; boolean → "true"/"false"; object/array → JSON string; everything else → its string form.

### 2.9 Event labels & filter groups
The client maintains a static map from raw event key (e.g. `space.created`) to a human label (e.g. "Created space"). The filter dropdown groups a curated subset of events under category headers. Categories and their events:

| Group | Event keys |
|---|---|
| Workspace | workspace.updated, workspace.invite_created, workspace.invite_revoked |
| User | user.login, user.logout, user.created, user.deleted, user.deactivated, user.activated, user.role_changed, user.password_changed, user.mfa_enabled, user.mfa_disabled |
| Space | space.created, space.updated, space.deleted, space.member_added, space.member_removed |
| Group | group.created, group.updated, group.deleted, group.member_added, group.member_removed |
| Comment | comment.deleted |
| Page | page.trashed, page.deleted, page.restored, page.imported, page.exported, page.restricted, page.restriction_removed, page.permission_added, page.permission_removed, page.verification_created, page.verification_updated, page.verification_removed, page.verified, page.approval_requested, page.approval_rejected, page.marked_obsolete |
| Share | share.created, share.deleted |
| SSO | sso.provider_created, sso.provider_updated, sso.provider_deleted |
| API key | api_key.created, api_key.deleted |
| SCIM token | scim_token.created, scim_token.updated, scim_token.deleted |
| License | license.activated, license.removed |

The full label map also covers additional events that are displayable but not offered as filter options (e.g. workspace.created, workspace.invite_resent, user.password_reset, user.updated, user.mfa_backup_code_generated, api_key.updated, space.member_role_changed, space.exported, group creation labels). Labels are all present-tense phrases like "Created workspace", "Logged in", "Changed user role", "Verified page", "Created share link", "Activated license". All labels are passed through the i18n translation layer before display.

### 2.10 Resource linking
The Resource cell becomes a navigable link based on the entry's resource type:
- `group` → `/settings/groups/<resource.id>`
- `space` or `space_member` → `/s/<resource.slug>` (only when a slug is present; otherwise plain text)
- all other types → not linked (plain text)

### 2.11 Pagination
Cursor-based, forward and backward. Controls appear only when there is at least one item. "Next" advances using the server-provided next cursor; "Prev" steps back. The page uses a fixed page size of 50 items per request. Changing the event filter resets the cursor to the first page.

## 3. HTTP API Consumed

All endpoints are POST, authenticated (JWT/session), scoped to the caller's workspace, and require the caller to be an owner. All return HTTP 200 on success. Non-owners receive 403 Forbidden.

### 3.1 List audit entries
`POST /audit`

Request body (all fields optional except pagination defaults):

| Field | Type | Notes |
|---|---|---|
| event | string | Exact-match filter on event key |
| resourceType | string | Exact-match filter on resource type |
| actorId | string | Exact-match filter on actor id |
| spaceId | string | Exact-match filter on space id |
| startDate | string | ISO date; entries with createdAt ≥ this |
| endDate | string | ISO date; entries with createdAt ≤ this |
| limit | number | Page size, 1–100, default 20 (client sends 50) |
| cursor | string | Forward pagination cursor |
| beforeCursor | string | Backward pagination cursor |

Response: a pagination envelope `{ items: AuditLog[], meta: { limit, hasNextPage, hasPrevPage, nextCursor, prevCursor } }`. Items are ordered by createdAt descending, then id descending. See §4 for the item shape.

### 3.2 Get retention setting
`POST /audit/retention` — no body.
Response: `{ retentionDays: number }` (defaults to 365 when unset).

### 3.3 Update retention setting
`POST /audit/retention/update`
Request body: `{ auditRetentionDays: number }` — integer, min 1, max 36500.
Response: `{ retentionDays: number }` echoing the accepted value.

## 4. Client Data Shapes (Interface Contract)

### 4.1 Audit log entry
| Field | Type | Notes |
|---|---|---|
| id | string | |
| workspaceId | string | |
| actorId | string (optional) | May be absent for system actions |
| actorType | string | e.g. "user", "system" |
| event | string | Raw event key |
| resourceType | string | e.g. "space", "group", "page", "space_member" |
| resourceId | string (optional) | |
| spaceId | string (optional) | |
| changes | object (optional) | `{ before?: Record<string,any>, after?: Record<string,any> }` |
| metadata | object (optional) | Arbitrary key-value record |
| ipAddress | string (optional) | |
| createdAt | string | ISO timestamp |
| actor | object (optional) | `{ id, name, email, avatarUrl? }` — present only when the actor user resolves |
| resource | object (optional) | `{ id, name, slug?, slugId? }` — resolved resource summary; absent when nothing resolves |

Server-side resolution notes (behavioral, so the client can rely on them):
- The actor block is populated by joining the actor id to the users table; it is omitted when there is no matching user.
- The resource block is resolved by matching resourceId against spaces, groups, then pages (in that order): spaces yield `{id, name, slug}`, groups yield `{id, name}`, pages yield `{id, name(=page title), slugId}`. When none match, the server derives a display name from metadata (trying, in order, resourceName, name, title, email, spaceName, userId, groupId) and returns `{id: resourceId, name}`; if neither a resourceId nor a derivable name exists, resource is omitted.

### 4.2 List params (client → service)
`{ event?, resourceType?, actorId?, spaceId?, startDate?, endDate?, cursor?, limit? }` — matches §3.1.

### 4.3 Pagination envelope
`{ items: T[], meta: { limit: number, hasNextPage: boolean, hasPrevPage: boolean, nextCursor: string|null, prevCursor: string|null } }`.

## 5. Permissions / Roles

- **Owner-only.** Every audit endpoint enforces that the authenticated user's workspace role is `owner`; otherwise 403. The client independently hides the nav item and blanks the page for non-owners, and additionally requires admin/owner-level route protection on the settings section.
- **Feature-gated.** The nav entry is conditioned on an audit-logs feature/entitlement flag and on the self-hosted environment. The flag is treated as a locally-available (self-hosted) feature.

## 6. Integration Points in Our Client

| Concern | Integration |
|---|---|
| Route | Lazy-loaded audit-logs page mounted at `/settings/audit` inside the settings route subtree. |
| Settings navigation | An "Audit log" item (history icon) in the settings sidebar, gated by the audit feature flag, `owner` role, and self-hosted environment. |
| Data layer | Query hooks over the three endpoints: a list query (keyed by params, keeps previous data across page changes for smooth pagination), a retention-get query, and a retention-update mutation that invalidates the retention query and shows success/error toasts. |
| Shared UI | Reuses the app's cursor-pagination hook, generic Paginate control, settings page title, avatar component, no-results row, and date formatter. |
| i18n | All labels, headings, event labels, toasts, and helper text pass through the translation layer. |

## 7. Edge Cases & Validation

- **Non-owner access**: Page renders nothing; API returns 403. Both layers enforce independently.
- **Missing actor**: Show italic "System" instead of avatar/name/email.
- **Missing resource**: Show em dash; no link.
- **Space/space_member without slug**: Resource name shown as plain text (no link) even though the type is normally navigable.
- **Non-expandable entries**: No chevron, row not clickable, no detail panel.
- **Empty changes/metadata**: Corresponding detail section is omitted; if an entry has neither, it is not expandable at all.
- **Value formatting**: null/undefined → "—"; booleans → "true"/"false"; objects/arrays → JSON; else string.
- **Retention amount clamping**: Enforced ≥1 on the client before sending; server validates integer within 1–36500. A non-numeric amount falls back to 1.
- **Retention no-op**: Save does not send a request when the computed day count equals the current stored value.
- **Retention default**: 365 days assumed whenever the stored value is unavailable.
- **Filter change resets pagination** to the first page to avoid stale cursors.
- **Page size**: Client requests 50; server caps limit at 100 and defaults to 20 if omitted.
- **Date filters**: startDate/endDate are inclusive bounds on createdAt; supplied as ISO strings.
- **Ordering stability**: Results are ordered by createdAt then id (both descending) so cursor pagination is deterministic across entries sharing a timestamp.
