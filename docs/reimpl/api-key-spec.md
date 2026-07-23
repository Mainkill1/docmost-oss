# Behavior Specification: API Keys (Programmatic API Tokens)

Clean-room behavior specification. Describes WHAT the feature does and the interface
contract it must satisfy, so a developer who has never seen the reference implementation
can build a compatible client. Facts and interfaces only — no implementation.

---

## 1. Purpose & User-Facing Behavior

API keys are long-lived bearer tokens that let a user (or an integration acting on their
behalf) call the product's HTTP API without going through interactive login. A key is
created interactively in the settings UI, the secret token value is shown exactly once at
creation time, and thereafter only metadata about the key is visible. Keys can be renamed
and revoked. Each key optionally carries an expiration date, after which it stops working.

Two audiences exist:

- **Per-user keys** — a signed-in user manages the keys they personally created.
- **Workspace-wide keys** — an administrator views keys created by every user in the
  workspace (an oversight/management surface).

A workspace-level policy toggle can restrict key creation so that only admins/owners may
create new keys; existing keys created by non-admins keep working when the policy is on.

The secret token is only ever returned in the create response. It is never retrievable
afterward — the UI must make the user copy it before dismissing the confirmation.

---

## 2. UI/UX Flow

### 2.1 Screens

There are two list screens sharing the same table and modals:

| Screen | Audience | Distinguishing behavior |
|---|---|---|
| Account API keys | Current user | Lists only the current user's keys. No "User" column. |
| Workspace API management | Admins only | Lists keys across all users. Adds a "User" column showing each key's creator (avatar + name). Also shows the admin restriction toggle. Renders nothing if the viewer is not an admin. |

Each screen has: a page title, a short descriptive blurb linking to external API
documentation, a "Create API Key" action button (top-right), the keys table, and cursor
pagination controls below the table (shown only when at least one key exists).

### 2.2 Table

Columns, left to right:

| Column | Content | Empty/derived rendering |
|---|---|---|
| Name | Key's descriptive name (emphasized). | — |
| User | (Workspace screen only) creator avatar + name. | Omitted on account screen. |
| Last used | Localized date the key last authenticated a request. | "Never" when null. |
| Expires | Localized expiration date. | "Never" when null; "Expired" when the date is in the past. |
| Created | Localized creation date. | — |
| (actions) | Per-row overflow menu. | — |

The row overflow menu offers **Rename** (opens the update modal) and **Revoke** (opens the
revoke confirmation, styled as destructive). When the list is empty, the table body shows an
empty-state placeholder spanning all columns. A loading state is shown while fetching.

### 2.3 Create flow

Clicking "Create API Key" opens a modal with:

- **Name** — required text field, autofocused, placeholder prompting a descriptive name.
- **Expiration** — a single-select with preset options: 30 days, 60 days, 90 days, 365 days,
  Custom, and No expiration. Each dated preset's label shows the resolved absolute date
  (e.g. "30 days (Feb 22, 2026)") computed relative to now. Default selection is 30 days.
- **Custom expiration date** — a date picker shown only when "Custom" is selected; it
  disallows past dates (minimum = today).

On submit the client computes the effective expiration:
- A numeric preset → now + N days, as an ISO-8601 timestamp.
- "No expiration" → omit the expiration field entirely.
- "Custom" → the picked date value.

Submit is disabled/spinner while the request is in flight. On success the modal closes, the
form resets, and the **key-created** confirmation opens. On error the modal stays open.

### 2.4 Key-created confirmation

A modal that appears only right after a successful creation:

- A prominent warning that the token must be copied now and cannot be viewed again.
- A read-only text field containing the full secret token, with a copy-to-clipboard button.
- A single acknowledgement button that dismisses the modal.

This is the only place the raw token is ever displayed.

### 2.5 Rename flow

The update modal has a single required **Name** field pre-filled with the key's current
name, plus Cancel and Update actions. On success it closes and the list refreshes with a
success notification.

### 2.6 Revoke flow

A confirmation modal naming the key and warning that the action is irreversible and that any
application using the key will stop working. Actions are Cancel and a destructive Revoke. On
success it closes and the list refreshes with a "revoked" notification.

### 2.7 Admin restriction toggle (workspace screen only)

A labeled on/off switch: "Restrict API key creation to admins", with helper text explaining
that only admins/owners can create new keys and existing member keys keep working. Toggling
it persists a workspace setting (see §3.5). The control may be gated behind a plan/feature
entitlement (disabled with an upgrade tooltip when the feature is unavailable).

### 2.8 Notifications & error surfacing

Success actions (create/update/revoke) show a transient success notification. Failed
mutations show the server-provided error message in a red/error notification. List loading
failures leave the table in its loading/empty presentation.

---

## 3. HTTP API Contract (server already exposes this)

All endpoints are authenticated as the signed-in user (session/JWT). All are HTTP `POST`
and return HTTP `200 OK` on success. Base path segment: `api-keys`.

### 3.1 List keys — `POST /api-keys`

Request body (pagination options):

| Field | Type | Required | Notes |
|---|---|---|---|
| `limit` | number | no | Page size; defaults to 25 when omitted. |
| `cursor` | string | no | Opaque pagination cursor. |

Returns keys created by the requesting user in the current workspace, newest first,
excluding revoked keys. Response:

| Field | Type | Notes |
|---|---|---|
| `items` | array of Key objects (see §4) | Token field is NOT included. |
| `meta` | object | Pagination metadata. |
| `meta.limit` | number | Echoes effective limit. |
| `meta.hasNextPage` | boolean | |
| `meta.hasPrevPage` | boolean | |
| `meta.nextCursor` | string \| null | |
| `meta.prevCursor` | string \| null | |

### 3.2 Create key — `POST /api-keys/create`

Request body:

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | yes | Descriptive label. |
| `expiresAt` | ISO-8601 date string | no | Omit for a non-expiring key. Must be in the future. |
| `scopes` | string array | no | Subset of the known scope values (§7). Defaults to the full default scope set when omitted or empty. |

Response: a single Key object (§4) that additionally includes a `token` field — the raw
secret. This is the only response that contains `token`.

### 3.3 Update (rename) key — `POST /api-keys/update`

Request body:

| Field | Type | Required |
|---|---|---|
| `apiKeyId` | string | yes |
| `name` | string | yes |

Only the requesting user's own, non-revoked key may be updated. Response: the updated Key
object (§4), without `token`. If no matching key exists, the server returns an error.

### 3.4 Revoke key — `POST /api-keys/revoke`

Request body:

| Field | Type | Required |
|---|---|---|
| `apiKeyId` | string | yes |

Soft-deletes (revokes) the requesting user's own key. Returns an empty success response.
Revocation is permanent; the key no longer authenticates requests.

### 3.5 Workspace restriction setting (adjacent endpoint)

The admin toggle persists through the existing workspace-update endpoint by sending a
boolean field indicating whether API-key creation is restricted to admins. The returned
workspace object reflects the new value, which the client reads back from workspace settings
(a nested `settings.api.restrictToAdmins` boolean).

### 3.6 Authentication using a key (context, not client-managed)

An issued token is presented as a bearer credential on API requests. The server validates
that the key exists, is not revoked, and is not past its expiration, that the owning user is
active, and stamps the key's "last used" timestamp on each successful use. The client under
this spec does not implement validation; it only creates/lists/renames/revokes keys.

---

## 4. Client Data Shapes (interface contract)

Field names below are the wire contract and must match exactly. Types are the client-facing
TypeScript-style shapes.

**Key object** (returned by list/create/update):

| Field | Type | Notes |
|---|---|---|
| `id` | string | Identifier. |
| `name` | string | Descriptive label. |
| `token` | string (optional) | Present ONLY in the create response. |
| `creatorId` | string | User who created the key. |
| `workspaceId` | string | Owning workspace. |
| `expiresAt` | string \| null | ISO-8601 timestamp, or null for non-expiring. |
| `lastUsedAt` | string \| null | ISO-8601 timestamp, or null if never used. |
| `createdAt` | string | ISO-8601 timestamp. |
| `updatedAt` | string | ISO-8601 timestamp. |
| `scopes` | string array | Effective scope values (§7). |
| `creator` | object (partial user) | Present on list responses; `{ id, name, email }` and typically an avatar reference for display. May be absent on create/update responses. |

**Create request**: `{ name: string; expiresAt?: string; scopes?: string[] }`

**Update request**: `{ apiKeyId: string; name: string }`

**Revoke request**: `{ apiKeyId: string }`

**Paginated list result**: `{ items: Key[]; meta: { limit, hasNextPage, hasPrevPage, nextCursor, prevCursor } }`

Note: the reference client's minimal type omits `scopes`, `updatedAt`, and `email`; the
server nonetheless returns them. Implementers should model the full server response above.

---

## 5. Permissions / Roles

| Action | Who may perform it |
|---|---|
| View own keys (account screen) | Any authenticated user, unless the restrict-to-admins policy is on AND the user is not an admin — in which case creation is blocked but viewing existing keys remains available. |
| Create a key | Any authenticated user by default. When the workspace restrict-to-admins policy is on, only admins/owners may create; non-admins see an informational notice instead of the create button. |
| Rename / revoke a key | The key's creator (server enforces creator + workspace ownership on every mutation). |
| View workspace-wide keys | Admins/owners only. The workspace management screen renders nothing for non-admins. |
| Toggle the restrict-to-admins policy | Admins/owners (workspace-settings permission), possibly gated behind a plan entitlement. |

The server independently scopes every list/update/revoke to the requesting user's own keys
and workspace, so client-side gating is UX-only, not a security boundary.

---

## 6. Integration Points in the Client App

| Concern | Placement |
|---|---|
| Account-level route | Settings route `account/api-keys` → renders the per-user keys page. |
| Workspace-level route | Settings route `api-keys` → workspace API management (admin) page. (In the current build this workspace route renders a "feature unavailable locally" placeholder; the per-user account route is the live surface.) |
| Settings sidebar | An "API keys" entry under the Account settings group, keyed with a key icon, gated by the API-keys feature entitlement, with prefetch on hover. |
| Page framing | Each page uses the shared settings page-title component and sets a document title. |
| Data layer | A service module wraps the four endpoints; query/mutation hooks wrap them for cache management, invalidating the key-list cache on create/update/revoke and surfacing success/error notifications. The list cache should not be persisted (treat as always-stale) since it reflects security-sensitive state. |
| MCP hint (optional) | When the workspace has an MCP/AI integration enabled and the user may create keys, the account screen may show an informational banner pointing to the MCP server URL and docs. This is optional and independent of core key management. |

---

## 7. Edge Cases & Validation Rules

**Client-side validation**

- Name is required and must be non-empty on both create and rename; block submit otherwise.
- Custom expiration date cannot be in the past (date picker minimum is today).
- "No expiration" must send no expiration field at all (not an empty string or null).
- Numeric presets resolve to an absolute future ISO timestamp at submit time.

**Server-side validation / behavior the client must handle**

- `expiresAt`, if provided, must be a valid ISO date strictly in the future; otherwise the
  server rejects with a "must be in the future" error. Surface the message.
- Update/revoke of a non-existent, foreign-owned, or already-revoked key returns an error
  ("not found"); surface it and leave UI state intact.
- Revoked (soft-deleted) keys never appear in list results.
- Expired keys still appear in list results (shown as "Expired") but no longer authenticate.

**Display edge cases**

- `lastUsedAt` null → "Never".
- `expiresAt` null → "Never"; past `expiresAt` → "Expired"; otherwise the localized date.
- Empty list → empty-state row spanning all columns; hide pagination controls.
- Workspace screen for a non-admin → render nothing.

**Token handling**

- The raw `token` is present only in the create response. Display it once, offer copy, and
  never re-request or persist it. After the confirmation modal is dismissed it is gone.

**Scopes**

- Known scope values (the server's accepted set): `wiki:read`, `wiki:write`, `files:read`,
  `files:write`, `search:read`, `spaces:write`. Omitting scopes on create yields the full
  default set (all six). The current UI does not expose scope selection; keys receive the
  default set. Any client-sent scopes must be a subset of the known values or the server
  rejects the request. Duplicate scope values are de-duplicated by the server.

**Pagination**

- List responses in the current server build report `hasNextPage`/`hasPrevPage` as false and
  null cursors (single-page behavior); the client should still read pagination from `meta`
  rather than assume, so it stays correct if server paging is enabled later.
