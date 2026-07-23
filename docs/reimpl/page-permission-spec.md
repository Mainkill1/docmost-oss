# Page Permission — Behavior Spec

Clean-room, behavior-only specification. Describes WHAT the page-permission
feature does so it can be reimplemented without reference to upstream source.
No source code, structure, comments, or naming is reproduced here.

---

## 1. Purpose & User-Facing Behavior

Page permissions let a workspace member restrict an individual page (and, by
inheritance, its descendant pages) so that only explicitly listed users and
groups can view or edit it. Without a restriction, a page is governed by the
space's own membership/role rules ("open" — everyone in the space can access
per their space role). With a restriction, the page becomes "restricted" and
only listed members retain access at the role granted to them.

Two page-level roles exist:

- **Can view (reader):** may read the page only.
- **Can edit (writer):** may edit the page content and manage its access list
  (add/remove members, change roles, lift the restriction).

Key behaviors:

- Restricting a page creates a direct restriction on that page.
- A page with no direct restriction may still be affected by a restriction on
  an ancestor page ("inherited restriction"). Access to such a page requires
  the user to have permission on every restricted ancestor in the chain.
- A restricted page cannot be published/shared publicly (the public-sharing
  tab is disabled while the page is restricted).
- The feature is gated behind an enterprise/paid capability flag. When the
  capability is absent, the access-management UI is replaced by an upsell
  message and only the publish flow remains.

---

## 2. UI/UX Flow

The feature is surfaced through a **Share** button on the page toolbar/header.

### 2.1 Share button
- Renders as a compact "Share" button.
- Shows a small badge overlay indicating page state:
  - Lock badge (e.g., red) when the page is restricted.
  - Globe badge (e.g., green) when the page is publicly shared.
  - No badge otherwise.
- Clicking opens the Share modal. Initial tab selection:
  - If the page is publicly shared → open on the Publish tab.
  - Else if the permission capability is enabled → open on the Access tab.
  - Else → open on the Publish tab.

### 2.2 Share modal
A modal titled "Share" with two tabs:

- **Access** tab (page permissions).
- **Publish** tab (public web sharing). The Publish tab shows a small
  processing/active indicator when the page is currently publicly shared.

### 2.3 Access tab states

| State | What is shown |
|---|---|
| Capability disabled | Lock icon + "Page permissions" heading + explanatory text that this is an enterprise feature. No controls. |
| Loading | Centered spinner while restriction info / page id is resolving. |
| Ready | The permission management panel (below). |

**Permission management panel** contents, in order:

1. **Inherited-restriction banner** (only when the page inherits a restriction
   from an ancestor): an info panel reading roughly "Inherited restriction —
   access limited by <ancestor page title>", where the ancestor title is a
   link that navigates to the ancestor page. If the ancestor has no title, a
   fallback "Untitled" label is shown.

2. **General access selector** — a dropdown/menu control letting the manager
   pick between two options:
   - "Open" (or, when a restriction is inherited, "Restricted by parent" /
     "use only inherited restrictions") = no direct restriction on this page.
   - "Restricted" = add a direct restriction on this page.
   Selecting "Restricted" from "Open" restricts the page; selecting "Open"
   from "Restricted" removes the direct restriction. The control is disabled
   when the current user lacks manage rights. A helper caption below explains
   the current state.

3. **Add-members row** (only when the page has a direct restriction AND the
   current user can manage): a multi-select for choosing users and groups, a
   role dropdown (Can edit / Can view, defaulting to Can edit), and an "Add"
   button. "Add" is disabled until at least one member is selected. On submit,
   the selected members are granted the chosen role and the selection clears.

4. **People-with-access list** (only when the page has a direct restriction):
   a scrollable list of the users and groups that have explicit permission,
   with a "People with access" header. When the manager can manage, a
   "Remove all" action appears in the header.

### 2.4 Members list behavior
- Each row shows an avatar (user) or group icon (group), the display name, and
  a secondary line (user email, or a formatted member count for groups).
- The current user's own row is labeled "(You)".
- Each row shows the member's role. If the row is the current user or the
  viewer cannot manage, the role is shown as read-only text. Otherwise the
  role is a dropdown menu offering the two roles (each with label +
  description) and a red "Remove access" action.
- Changing a role updates it immediately; removing a member opens a
  confirmation dialog ("Are you sure you want to remove this member's
  access…") before removing.
- "Remove all" opens a confirmation dialog warning that the page will become
  open to everyone in the space, then lifts the restriction entirely.
- Sorting: the current user's own row is pinned first; groups are ordered
  before individual users; remaining order is otherwise stable.
- The list is paginated with infinite scroll: a sentinel at the bottom of the
  scroll viewport triggers loading the next cursor page when it becomes
  visible; a small spinner shows while the next page loads.
- If there are no members, the list section renders nothing.

### 2.5 Publish tab states
This tab governs public web sharing (a separate share subsystem) and is
included here because it is co-hosted in the same modal:

| Condition | Behavior |
|---|---|
| Trial (cloud) | Upsell: "Upgrade to share pages" + link to billing. |
| Sharing disabled at workspace or space | Message that public sharing is disabled at that level. |
| Page is restricted | Message: "Restricted pages cannot be shared publicly." No toggle. |
| Page inherits sharing from an ancestor | Shows the ancestor it inherits sharing from + the public link. |
| Normal | A "Share to web" toggle; when on, shows the public link (copy + open-in-new), plus toggles for "Include sub-pages" and "Search engine indexing". |

---

## 3. HTTP API Consumed

All calls are HTTP POST with a JSON body; responses are JSON. All are
page-scoped and identify the page by `pageId` (the internal page UUID, not the
slug). Endpoints that mutate return an empty/void body; read endpoints return
the shapes in section 4.

| Purpose | Method & Path | Request body | Response |
|---|---|---|---|
| Restrict page (create direct restriction) | POST `/pages/restrict` | `{ pageId }` | void |
| Remove restriction (make page open again) | POST `/pages/remove-restriction` | `{ pageId }` | void |
| Add permission(s) | POST `/pages/add-permission` | `{ pageId, role, userIds?, groupIds? }` | void |
| Remove permission(s) | POST `/pages/remove-permission` | `{ pageId, userIds?, groupIds? }` | void |
| Update a member's role | POST `/pages/update-permission` | `{ pageId, role, userId? | groupId? }` | void |
| List members with access (paginated) | POST `/pages/permissions` | `{ pageId, cursor? }` | `IPagination<IPagePermissionMember>` |
| Get restriction/access info for page | POST `/pages/permission-info` | `{ pageId }` | `IPageRestrictionInfo` |

Notes:
- `role` uses the string values `"reader"` or `"writer"`.
- Add/remove accept arrays so a batch of users and/or groups can be granted or
  revoked in one call. Update targets exactly one user OR one group.
- On any error, the server returns a JSON body containing a `message` field;
  the client surfaces that message (or a generic fallback) as a toast.

### Related existing server endpoint (already present)
The page detail endpoint (POST `/pages/info`, and the create/update page
responses) already returns a `permissions` object `{ canEdit, hasRestriction }`
computed from the same access rules; the client uses `permissions.hasRestriction`
to drive the lock badge and to gate publishing. The seven endpoints above are
what this feature additionally requires; the server currently exposes the
supporting data-access layer (see section 5) but the HTTP controller routes for
them are not yet wired up in our codebase.

---

## 4. Client Data Shapes (interface contract)

**Role enum** — string union with values `"reader"` and `"writer"`.

**Add-permission request**
| Field | Type | Notes |
|---|---|---|
| pageId | string | required |
| role | role enum | required |
| userIds | string[] | optional |
| groupIds | string[] | optional |

**Remove-permission request**
| Field | Type | Notes |
|---|---|---|
| pageId | string | required |
| userIds | string[] | optional |
| groupIds | string[] | optional |

**Update-role request**
| Field | Type | Notes |
|---|---|---|
| pageId | string | required |
| role | role enum | required |
| userId | string | optional (exactly one of userId/groupId) |
| groupId | string | optional |

**Restriction info** (`IPageRestrictionInfo`)
| Field | Type | Notes |
|---|---|---|
| restrictionId | string? | id of the direct restriction, if any |
| hasDirectRestriction | boolean | this page itself is restricted |
| hasInheritedRestriction | boolean | an ancestor is restricted |
| inheritedFrom | object? | `{ id, slugId, title }` of the nearest restricted ancestor |
| userAccess | object | `{ canView, canEdit, canManage }` for the current user |

**Permission member** — a discriminated union on `type`:

Common fields: `id` (string), `name` (string), `role` (string),
`createdAt` (string/date).

| type = "user" adds | Type |
|---|---|
| email | string |
| avatarUrl | string \| null |

| type = "group" adds | Type |
|---|---|
| memberCount | number |
| isDefault | boolean |

**Paginated list** (`IPagination<T>`): `{ items: T[], meta: { hasNextPage, nextCursor, ... } }`.
The client requests the next page using `meta.nextCursor` as `cursor` while
`meta.hasNextPage` is true.

**Role option metadata** (client-side, for the role dropdowns):
| label | value | description |
|---|---|---|
| Can edit | writer | Can edit page and manage access |
| Can view | reader | Can only view page |

---

## 5. Permissions / Roles

### Page-level roles
- **writer:** view + edit content + manage the access list.
- **reader:** view only.

### Effective-access resolution (server rules, to be preserved)
Access to a page depends on the chain of the page plus all its ancestors:

1. **No restricted ancestor anywhere in the chain** → the page is "open"; fall
   back to the space CASL ability (space membership/role decides view/edit).
2. **One or more restricted ancestors** → the user must have an explicit
   permission entry (direct user grant, or membership in a granted group) on
   **every** restricted ancestor. Missing on any one denies access entirely.
3. When access is granted, **edit** capability is decided by the role on the
   **nearest** restricted ancestor: `writer` → can edit, `reader` → view only.
   (When a member appears via multiple grants on the same nearest ancestor,
   the higher role — writer — wins.)

Derived flags used by the UI:
- `canView` — passes rule 2 (or page is open and user is a space member).
- `canEdit` — role on nearest restricted ancestor is writer (or open + space
  edit ability).
- `canManage` — the ability to change the access list; granted to page
  writers (and space managers/admins). The "Restricted/Open" selector, the
  add-members row, per-row role menus, and "Remove all" are all gated on
  `canManage`.

### Group semantics
- A group grant confers the group's role on all its members.
- Groups may be default groups (flagged `isDefault`); default groups typically
  represent the whole space membership.
- Members list shows groups before individual users.

### Server-side supporting layer (already present in our codebase)
The data model and access-evaluation logic already exist server-side and
should back the endpoints:

- **Tables:** `page_access` (one row per directly-restricted page, with
  `page_id`, `workspace_id`, `space_id`, `access_level`, `creator_id`,
  timestamps) and `page_permissions` (one row per user/group grant, with
  `page_access_id` → cascade-deleted, `user_id` XOR `group_id`, `role`,
  `added_by_id`, timestamps; unique per (access,user) and (access,group)).
- **Access service:** validates can-view, can-view-with-permissions
  (returns `{ canEdit, hasRestriction }`), can-edit, and can-comment; throws
  a forbidden error when denied. Comment permission additionally honors a
  space "allow viewer comments" setting.
- **Repo:** recursive-ancestor SQL that computes, for a user+page,
  `hasAnyRestriction`, `canAccess`, and `canEdit`; direct/inherited restriction
  breakdown; paginated members (cursor-based, groups first, name/email search);
  bulk filters for filtering accessible page IDs, sidebar has-children checks,
  hiding restricted subtrees from public shares, and resolving which candidate
  users may access a page. Edit-capability results are cached briefly per
  (user,page).

---

## 6. Integration Points in Our Client

- **Page toolbar/header:** the Share button (with lock/globe badge) is mounted
  where page-level actions live; it opens the Share modal.
- **Capability gate:** the Access tab is only functional when the page-
  permissions capability/feature flag is on; otherwise an upsell renders.
- **Page query/cache:** the lock badge and publish gating read
  `page.permissions.hasRestriction` from the page detail query. Restricting or
  unrestricting must update that cached flag and refresh restriction info.
- **Space membership picker:** the add-members multi-select reuses the space
  member/group selector; selected ids are prefixed to distinguish users from
  groups (a `user-` / `group-` style prefix is stripped before sending
  `userIds` / `groupIds`).
- **Current user atom:** used to pin the current user's row and render "(You)".
- **Router:** the inherited-restriction banner links to the ancestor page URL
  (built from space slug + ancestor slug id + title).
- **Cache invalidation after mutations:**
  - restrict/unrestrict → update the page's `hasRestriction`, invalidate
    restriction-info, clear the members list cache.
  - add/remove permission → invalidate the members list.
  - update role → refetch the members list.
- **Publish tab:** integrates with the separate public-share subsystem
  (create/update/delete share), and is disabled when the page is restricted.

---

## 7. Edge Cases & Validation

- **Empty add:** "Add" does nothing / is disabled when no members selected.
- **Mixed batch:** a single add/remove may include both users and groups;
  omit the array that is empty rather than sending an empty list.
- **Update targets one member:** update-role must specify exactly one of
  userId or groupId.
- **Self-management:** the current user's own row cannot have its role changed
  or be removed via the row menu (shown read-only). Removing all access is
  still possible via "Remove all".
- **Remove-all confirmation:** warns the page becomes open to everyone in the
  space before lifting the restriction.
- **Remove-member confirmation:** requires confirming before revoking a
  member.
- **Restricted + publish conflict:** publishing is blocked while restricted;
  the server also rejects sharing a restricted page. Conversely the UI should
  not present both an active public share and a restriction as compatible.
- **Inherited-only page:** a page with an inherited but no direct restriction
  shows the inherited banner and lets a manager add a direct restriction on
  top; the general-access control reflects "restricted by parent" as the
  base state.
- **Ancestor without title:** show a fallback label ("Untitled") for the
  inherited-from link.
- **Traversal denial:** if the user lacks permission on any restricted
  ancestor, they are denied even if directly granted on the page itself.
- **Nearest-ancestor role precedence:** edit capability follows the nearest
  restricted ancestor's role, not the page's own grant, when both exist.
- **At least one writer:** the server tracks a writer count per restriction
  (to avoid orphaning a restricted page with no one able to manage it);
  removal/role-change flows should not leave a restricted page with zero
  writers.
- **Group member count / default group:** group rows display member count and
  a default-group flag; a default group effectively grants the whole space.
- **Pagination:** members load incrementally; the list keeps previously loaded
  pages and appends, stopping when `hasNextPage` is false.
- **Loading/guard states:** restriction info must be present (and a real
  page id resolved) before rendering the management panel; otherwise show a
  spinner.
- **Error surfacing:** mutation failures show the server `message` (or a
  localized fallback) as a toast; the optimistic UI should reconcile with the
  refetched/invalidated data.

---

*Behavior-only. Implementation (routes, DTO validation, SQL) is left to the
implementer; the server data-access layer described in section 5 already
exists in our codebase and should back the seven endpoints in section 3.*
