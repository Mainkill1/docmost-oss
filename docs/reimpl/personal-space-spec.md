# Personal Space — Behavior Specification

Clean-room behavior spec. Describes WHAT the feature does, not how upstream implements it.
An implementer working only from this document should be able to reproduce equivalent behavior.

## 1. Purpose & User-Facing Behavior

A personal space is a private space that belongs to a single user. It gives each member a
private area within the workspace to keep their own pages, separate from shared team spaces.

Key facts:

- Each user may own at most **one** personal space per workspace.
- The owner is automatically the administrator of their personal space.
- Personal spaces behave like ordinary spaces once created (same page/content model, same
  space URL scheme); the only distinguishing attribute is that they are flagged as personal
  and are private to the owner.
- The feature is gated two ways:
  1. A **licensed capability** must be present on the workspace (a paid/entitlement feature).
  2. A **workspace-level toggle** ("Allow personal spaces") must be enabled by an admin.
- If either gate is off, members cannot create personal spaces.

## 2. UI/UX Flow

### 2.1 Workspace admin setting

Location: workspace settings screen.

Control: a labeled toggle switch.

| Element | Behavior |
|---|---|
| Title | "Allow personal spaces" |
| Description | "Members can create their own personal space." |
| Toggle initial state | Reflects the current workspace setting (on/off). |
| Toggle disabled when | The workspace lacks the licensed capability. |
| Disabled hover | Shows an upgrade tooltip prompting the user to upgrade the plan. |
| On change | Persists the new value to the workspace; updates local workspace state on success. |
| On error | Shows an error notification with the server-provided message. |

### 2.2 Access / create entry point

Location: the user account menu (top-of-app user dropdown), alongside profile/preferences items.

The menu shows exactly one of the following, driven by state:

| Condition | Menu item shown | Action |
|---|---|---|
| User already has a personal space | "Personal space" | Navigates to that space's URL. |
| No personal space AND capability licensed AND workspace toggle enabled | "Create personal space" | Opens the create modal. |
| No personal space AND (capability unlicensed OR toggle disabled) | (nothing) | No personal-space item is shown. |

### 2.3 Create modal

Opened from the "Create personal space" menu item.

| Element | Behavior |
|---|---|
| Title | "Create personal space" |
| Field: Space name | Required text input, autofocused. |
| Prefilled value | The user's first name formatted as "{firstName}'s space"; empty if the user has no name. |
| Submit button | Label "Create"; shows a loading state while the request is in flight. |
| On success | Closes the modal and navigates to the newly created space's URL (by slug). |
| On error | Shows an error notification with the server-provided message; modal stays open. |

Empty/error states:

- Validation errors are shown inline on the name field (see §7).
- Server errors (e.g., already has a personal space, feature disabled) surface as a notification.

## 3. HTTP API Consumed

Two endpoints, both POST with a JSON body. Authentication is by the normal session/workspace
context (no user/workspace IDs passed in the body — they come from the authenticated request).

### 3.1 Get current user's personal space

| | |
|---|---|
| Method | POST |
| Path | `/personal-space/info` |
| Request body | Empty object `{}` |
| Response | A space object (see §4), or `null` if the user has none |

### 3.2 Create personal space

| | |
|---|---|
| Method | POST |
| Path | `/personal-space/create` |
| Request body | `{ "name"?: string }` — optional display name |
| Response | The created space object (see §4) |

### 3.3 Toggle workspace setting (separate existing endpoint)

The "Allow personal spaces" toggle is not a personal-space endpoint; it reuses the workspace
update endpoint with a single boolean field.

| | |
|---|---|
| Request field | `allowPersonalSpaces: boolean` |
| Response | The updated workspace object |
| Server enforcement | Rejected unless the workspace holds the licensed capability. |

## 4. Client Data Shapes (interface contract)

A personal space is represented by the same space object used everywhere else. Relevant fields
the client reads for this feature:

| Field | Type | Notes |
|---|---|---|
| `id` | string | Space identifier. |
| `name` | string | Display name. |
| `slug` | string | Used to build the space URL for navigation. |
| `isPersonal` | boolean (optional) | True for personal spaces. |
| `creatorId` | string | Owner of the space. |
| `description` | string | May be empty. |
| `createdAt` / `updatedAt` | date | Standard timestamps. |
| `memberCount` | number (optional) | 1 for a freshly created personal space. |

The `/personal-space/info` response is nullable: either a space object or `null`.

Create request shape: an object with an optional `name` string.

Workspace settings shape relevant to this feature:

| Field | Type | Meaning |
|---|---|---|
| `settings.spaces.allowPersonal` | boolean | Whether personal spaces are enabled workspace-wide. |
| (update DTO) `allowPersonalSpaces` | boolean | Field sent to toggle the above. |

## 5. Permissions & Visibility

| Rule | Detail |
|---|---|
| Who may create | Any workspace member, provided the capability is licensed and the workspace toggle is on. |
| Cardinality | One personal space per user per workspace (enforced server-side). |
| Ownership | Creator becomes the space administrator automatically on creation. |
| Visibility | Private to the owner — it is not a shared team space and is not exposed to other members through normal listings. |
| Capability gate | Creating/toggling requires the licensed "personal spaces" feature; without it the toggle is disabled and the create option is hidden. |
| Toggle authority | Enabling/disabling the workspace-wide setting is a workspace-admin action via workspace settings. |

Server-side uniqueness: a personal space is uniquely keyed by its owner among non-deleted
spaces, so a second create attempt by the same user must fail rather than create a duplicate.

## 6. Integration Points in Our Client

| Area | Integration |
|---|---|
| Data layer | A service with two calls (get personal space, create personal space) mapping to the two endpoints in §3. |
| Query/cache | A cached query keyed for "personal space" (enabled only when the capability is licensed) and a create mutation. On successful create, invalidate both the personal-space cache and the spaces list cache. |
| Account menu | Conditional "Personal space" / "Create personal space" item per the table in §2.2; the personal-space entry links to the space URL, the create entry opens the modal. |
| Create modal | Mounted from the account-menu host component; controlled open/close state. |
| Workspace settings | The "Allow personal spaces" toggle component embedded in the workspace settings page. |
| Navigation | On create success, route to the standard space URL derived from the returned slug. |
| Feature flag | A named capability flag (conceptually "spaces: personal") checked via the client's feature hook. |

## 7. Edge Cases & Validation

| Case | Expected behavior |
|---|---|
| Name too short | Name must be at least 2 characters (after trimming). Inline validation error. |
| Name too long | Name must be at most 100 characters. Inline validation error. |
| Whitespace-only name | Trimmed before validation; effectively fails the minimum-length rule. |
| Empty prefill (user has no name) | Field starts blank; user must type a valid name. |
| User already has a personal space | Menu shows "Personal space" (link) instead of "Create"; server rejects a duplicate create. |
| Capability unlicensed | Toggle disabled with upgrade tooltip; create option hidden even if a stale setting says enabled. |
| Toggle off | Create option hidden; existing personal spaces remain accessible via the "Personal space" link. |
| Create fails server-side | Error notification with server message; modal remains open, no navigation. |
| Toggle update fails | Error notification with server message; toggle state not changed locally. |
| Deleted personal space | A soft-deleted personal space does not count against the one-per-user limit, allowing the user to create a new one. |
| Query gating | The personal-space info query is only issued when the capability is licensed, avoiding needless calls. |
