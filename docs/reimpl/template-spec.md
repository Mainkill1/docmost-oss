# Templates — Behavior Specification

Clean-room behavior spec. Describes WHAT the feature does, not how upstream implements it.
An implementer working only from this document should be able to reproduce equivalent
behavior against our existing server endpoints under `apps/server/src/core/template`.

---

## 1. Purpose & User-Facing Behavior

Templates are reusable page blueprints. A user authors a template once (title, optional
icon, and rich document content) and can later spawn brand-new pages that start from a copy
of that content, instead of building each page from scratch.

Key facts:

- A template has a **title**, optional **icon** (emoji), optional **description**, and a
  rich-text **content** document (the same document/node model used by ordinary pages).
- A template has a **scope**: either **Global** (visible workspace-wide, `spaceId` is null)
  or bound to a single **Space** (`spaceId` set). Scope controls both visibility and who may
  manage it.
- "Using" a template creates a **new page** in a chosen destination (a space, optionally
  nested under a parent page). The new page copies the template's title, icon, and content.
  The template itself is unchanged and is not linked to the created page afterward.
- The whole feature is gated behind a licensed capability flag (call it the "Templates
  feature"). When the flag is off, template entry points are shown disabled with an upgrade
  hint, and template routes/actions are unavailable.
- Templates are workspace-scoped data; users only see Global templates plus templates in
  spaces they are a member of.

---

## 2. UI/UX Flow

### 2.1 Templates list page (route: `/templates`)

Full-page gallery of templates.

| Element | Behavior |
|---|---|
| Page title | "Templates" heading; browser tab title "Templates - {appName}". |
| "New template" button | Shown only if the user may create templates (see §5). Opens the Create Template modal. |
| Space filter | A searchable dropdown: "All templates" plus one entry per space the user belongs to. Selecting a space filters the grid to that space's templates; "All" clears the filter. |
| Grid | Responsive card grid (1 / 2 / 3 columns by width). While loading, shows placeholder skeleton cards. |
| Empty state | If no templates match, shows a dimmed "No templates found" message. |
| Load more | If more results exist, a "Load more" button appends the next page (cursor pagination, ~30 per page). |

**Template card** (one per template):

| Element | Behavior |
|---|---|
| Icon | Template emoji if set, else a generic document icon. |
| Title | Template title. |
| Scope label | Space name if space-scoped, else "Global". |
| Whole-card click / Enter / Space | Opens the Preview modal for that template. |
| "Use" button | Opens the Use (destination picker) flow for that template. Stops click propagation so it does not also open preview. |
| Overflow "⋯" menu | Shown only to users who may manage the template (workspace admins). Contains **Edit** (navigates to the editor) and **Delete** (opens a confirm dialog). |

**Delete confirmation:** a centered modal "Are you sure you want to delete this template?"
with Cancel / Delete (destructive). On confirm, deletes and removes the card; shows a
"Template deleted" notification.

### 2.2 Preview modal

Large read-only modal rendering the template as it would appear as a page.

| Element | Behavior |
|---|---|
| Header | Template icon + title (falls back to "Untitled"). |
| Body | Read-only rendered document (title as a large heading, author/updated meta line, then the content). Shows a loader while fetching full content. |
| "Use template" button | Advances to the destination-picker step (or immediately creates in a pre-selected space when the preview was opened from a space context — see §2.5). |
| "Edit" button | Shown only to managers; navigates to the template editor. |
| Close | Dismisses; when opened from the picker, returns to the picker list rather than closing everything. |

### 2.3 Create Template modal

| Field | Behavior |
|---|---|
| Title | Text input, autofocused, placeholder "Untitled". Required (create disabled while blank). Enter submits. |
| Scope | Searchable dropdown. Workspace admins additionally get a "Global" option (empty value). Members see only the spaces they belong to. |
| Cancel | Closes and resets the form. |
| Create | Enabled only with a non-blank title; shows loading while saving. On success: closes, shows "Template created successfully", and navigates to the editor for the new template (`/templates/{id}`). On error: red notification with the server message (fallback "Failed to create template"). |

### 2.4 Template editor (route: `/templates/{templateId}`)

Full-page rich editor for one template, styled like the page editor.

| Element | Behavior |
|---|---|
| Back link | "Templates" link returning to `/templates`. |
| Title input | Single-line, autofocused, placeholder "Untitled". Enter moves focus into the body. |
| Icon | Emoji picker button; selecting sets the icon, a remove action clears it. |
| Body | Full rich-text editor (same extensions/toolbars/menus as the page editor: slash command, bubble menu, link menu, tables, callouts, columns, optional AI menu, optional fixed toolbar per user preference). |
| Meta line | Shows "By {creator}" avatar/name and "Updated {relative time}". |
| Settings popover (gear) | Contains a **Scope** selector (same option rules as create). Editing it stages a draft; **Save** applies the scope (and notifies "Template scope updated" if it changed), **Cancel** discards. Escape closes the popover. |

**Autosave behavior:**

- Edits mark the document dirty and schedule a save ~30 seconds after the last change
  (debounced — each new edit resets the timer).
- A save is only attempted when dirty **and** the title is non-blank.
- Save status indicator: "Saving…" while in flight; a green check + "Saved" on success
  (auto-fades to idle after ~3s); "Save failed. Retry" (clickable to retry) on error.
- A save is also triggered when leaving the page: on component unmount if dirty, and on
  browser `beforeunload` (with an unsaved-changes prompt) if dirty.
- Initial load of an existing template populates title/icon/scope/content without marking
  dirty.

### 2.5 In-context template picker (from a space)

Reached from a space's context menu item "Templates" (disabled with an upgrade tooltip when
the feature flag is off). Opens a compact picker modal scoped to that space's context.

| Element | Behavior |
|---|---|
| Title | "Use a template". |
| Search box | Autofocused; client-side filters the loaded list by title (debounced ~200ms). |
| Scope toggle | When opened with a current space, a segmented control "This space" / "All templates" switches which templates load. Defaults to "This space". |
| Rows | Each row: icon (or document fallback), title, scope label ("Global" or space name), and a "Use" button. |
| Row click | Opens the Preview modal for that template (returns to the list on close). |
| "Use" (row or preview) | If a space context is present, immediately creates the page in that space and navigates to it. Otherwise advances to the destination picker to choose space/parent. |
| "Browse all templates" | Link to the full `/templates` gallery. |

### 2.6 Destination picker (Use flow)

When no space is pre-selected, choosing "Use template" opens a destination picker:

| Element | Behavior |
|---|---|
| Title / action | "Choose destination" / action button "Create page". |
| Selection | User picks a target **space**, or a **page** within a space (which becomes the new page's parent). Search is restricted to spaces. Defaults to the template's own space when set. |
| On confirm | Calls the "use template" API with `{ templateId, spaceId, parentPageId? }`. On success, closes and navigates to the newly created page's URL. On error, shows a red notification (fallback "Failed to create page from template"). |

After a successful use, the newly created page is inserted into the space tree/sidebar
(same insertion path as normal page creation) and, when the currently open tree belongs to
the target space, broadcast to other clients viewing that space.

---

## 3. HTTP API Consumed

All endpoints are `POST`, JSON body, JWT-authenticated, and return HTTP 200. Paths are
relative to the API base.

| Purpose | Method + Path | Request body | Response |
|---|---|---|---|
| List templates | POST `/templates` | `{ spaceId?, cursor?, limit?, query?, beforeCursor? }` | Paginated list: `{ items: Template[], meta: PaginationMeta }` |
| Get one (full) | POST `/templates/info` | `{ templateId }` | `Template` including `content` |
| Create | POST `/templates/create` | `{ title, description?, content?, icon?, spaceId? }` | Created `Template` (with content) |
| Update | POST `/templates/update` | `{ templateId, title?, description?, content?, icon?, spaceId? }` | Updated `Template` (with content) |
| Delete | POST `/templates/delete` | `{ templateId }` | Empty (204-equivalent body) |
| Use (spawn page) | POST `/templates/use` | `{ templateId, spaceId, parentPageId? }` | The created `Page` object |

Request-field notes:

- `spaceId` — a valid space UUID, or (create/update) omitted/empty to mean Global. On
  update, omitting `spaceId` leaves scope unchanged; sending `null`/empty moves it to Global
  (subject to permission on both the old and new scope).
- `content` — the rich document as a JSON node tree; may be omitted/null for an empty
  template. The server validates it is a well-formed document and derives a plain-text index
  copy; malformed content is rejected as a bad request.
- `icon` — emoji string, or null/omitted to clear.
- List pagination is **cursor-based** ordered by title then id (ascending). `query` does a
  case/accent-insensitive substring match on title and description server-side; the in-space
  picker additionally does a client-side title filter.

Response meta shape (list): `{ limit, hasNextPage, hasPrevPage, nextCursor, prevCursor }`.

Error responses carry a `message`; the client surfaces it in notifications where noted.
Relevant server errors: 404 "Template not found", 404 "Space not found", 404 "Parent page
not found", 403 (forbidden — insufficient permission), 400 "Invalid template content".

---

## 4. Client Data Shapes (interface contract)

**Template** (as returned by the API; `content` present only on `/info`, `/create`,
`/update`):

| Field | Type | Notes |
|---|---|---|
| id | string | Template id. |
| title | string | |
| description | string \| null (optional) | |
| content | document JSON (optional) | Present only when full record requested. |
| icon | string \| null (optional) | Emoji. |
| spaceId | string \| null (optional) | Null ⇒ Global. |
| workspaceId | string | |
| creatorId | string | |
| lastUpdatedById | string (optional) | |
| creator | `{ id, name, avatarUrl? }` (optional) | Embedded author summary. |
| createdAt | string (ISO) | |
| updatedAt | string (ISO) | |

**Pagination wrapper**: `{ items: Template[], meta: { limit, hasNextPage, hasPrevPage,
nextCursor, prevCursor } }`.

**Use-template input**: `{ templateId: string, spaceId: string, parentPageId?: string }`.
**Use-template output**: a Page object (at minimum `id`, `slugId`, `title`, `icon`,
`position`, `spaceId`, `parentPageId`) — used to build the destination URL and insert a
sidebar tree node.

**Workspace settings flag consumed**: `settings.templates.allowMemberTemplates: boolean` —
whether non-admin members may create/manage templates.

---

## 5. Permissions & Roles

Visibility (list / read / use):

- A user may see Global templates plus templates in spaces they are a member of. The list
  endpoint filters to the user's accessible space ids automatically.
- Reading full content (`/info`) or using a space-scoped template requires membership in
  that template's space. Global templates are readable by any workspace member.
- Using a template additionally requires the user to have **create-page** permission in the
  **target** space, and (if a parent page is given) edit rights on that parent, which must
  live in the target space and not be deleted.

Management (create / update / delete):

- **Workspace admins/owners** may manage any template, including Global ones. Setting a
  space scope requires that space to exist in the workspace.
- **Members** may manage templates only when the workspace flag
  `templates.allowMemberTemplates` is true, only for **space-scoped** templates (never
  Global), and only in a space where they have manage-page permission.
- On update that changes scope, the user must satisfy the manage check for **both** the old
  and the new scope.

Client gating derived from the above:

- "New template" button and the create modal's "Global" scope option: admins always; members
  only when the flag is enabled (Global only for admins).
- Card overflow menu (Edit/Delete) and the preview "Edit" button: shown only to workspace
  admins.
- The whole feature (routes, sidebar item, in-context picker) is additionally gated by the
  licensed Templates feature flag; when off, entry points render disabled with an upgrade
  tooltip.

---

## 6. Integration Points in Our Client

| Location | Integration |
|---|---|
| Routes | `/templates` → templates list page; `/templates/:templateId` → template editor. Both behind the Templates feature flag / auth. |
| Global sidebar | A "Templates" nav item (template icon) linking to `/templates`, shown disabled when the feature flag is off. |
| Space context menu | A "Templates" item that opens the in-context template picker for that space; disabled with an upgrade tooltip when the flag is off; shown only to users who can manage pages in the space. |
| Page tree / sidebar | After "use template" succeeds, the created page is inserted into the space tree via the same path as normal page creation, and the creation is broadcast to other clients in that space. |
| Page URL builder | Used to navigate to the newly created page after a template is used. |
| Editor stack | The template editor and read-only preview reuse the shared page editor extensions, toolbars, and menus. |
| Destination picker | The shared space/page destination-picker component drives target selection in the Use flow. |

---

## 7. Edge Cases & Validation

- **Blank title:** Create is blocked client-side until the title is non-blank; the editor's
  autosave also refuses to save while the title is blank (edits stay pending).
- **Empty content:** Allowed — a template may have null/empty content; the resulting page is
  simply empty.
- **Malformed content:** Server rejects non-object / structurally-invalid documents as a bad
  request; the client surfaces the error message.
- **Scope change permissions:** Moving a template between Global and a space (or between
  spaces) is only allowed if the user can manage both the source and destination scope; else
  403.
- **Non-existent space on manage:** Assigning a scope to a space that does not exist in the
  workspace returns 404 "Space not found".
- **Use into a space without create rights:** 403 (no page created).
- **Invalid / cross-space / deleted parent page:** 404 "Parent page not found" (the parent
  must belong to the same target space and be editable by the user).
- **Template not found / not visible:** 404 "Template not found" for missing ids or
  templates outside the user's accessible scope.
- **Filtering by an inaccessible space:** The list returns no results rather than leaking
  templates from spaces the user cannot access.
- **Cross-space use from the gallery:** When the created page lands in a space other than the
  one currently open in the tree, the local tree is not mutated and no misplaced insert index
  is broadcast; those clients pick up the page on their next refetch.
- **Leaving the editor with unsaved edits:** Triggers a save on unmount and warns via the
  browser before-unload prompt; if the user stays, the pending save still completes.
- **Concurrent list cache updates:** Create prepends to, update replaces within, and delete
  removes from the cached list so the gallery reflects changes without a full refetch.
