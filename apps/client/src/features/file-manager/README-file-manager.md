# File Manager

A "smooth as butter" file-browser for the internal-wiki Docmost fork. It is a
**unified page/folder/file navigator** (see `folder-contract.ts`): Docmost pages
are already folder-like, so the browser walks the page tree AND real
"folders-in-a-page" that organize a page's attachments.

- **Mounted live** at the space Files route `/s/:spaceSlug/files-browser`
  (`pages/space/space-files.tsx`, linked from the space sidebar). Host anywhere
  with `<FileManager scope={{ spaceId }} />` (or `{ pageId }`).
- Renders, navigates (pages + folders), selects, sorts, filters, previews,
  and runs every operation (upload / new folder / rename / move / delete /
  download / copy-link) against real server endpoints with TanStack Query
  mutations (optimistic + invalidation), keyboard nav, and drag-and-drop move.

## The three node kinds (Docmost-native)

| Kind | Renders as | Opening it | Move/rename/delete here? |
|---|---|---|---|
| `page` | page icon + title | re-roots browser at that page (`BrowserReq.pageId`) → its sub-pages + folders + attachments | no (the browser organizes attachments, it doesn't restructure the wiki tree) |
| `folder` | folder icon | descends into the folder (`BrowserReq.folderId`) → sub-folders + files | **yes** — the value-add |
| `file` | type icon | opens the preview/details panel | yes (rename/move/delete) |

**Levels:** space root → top-level pages + space folders + space-root files;
page root → sub-pages + page folders + unfiled attachments; inside a folder →
sub-folders + files. Breadcrumbs mix `root` / `page` / `folder` crumbs, each
carrying the `(pageId, folderId)` location `/files/browser` needs.

---

## Architecture

```
features/file-manager/
├─ types/file-manager.types.ts     Node union (file|folder), scope, view/sort/filter,
│                                   selection & action contracts. The vocabulary.
├─ adapters/attachment-adapter.ts   IPageAttachment → FileManagerNode. Synthesises
│                                   VIRTUAL folders (grouping by `directory`) until
│                                   the server grows real ones. Only place that
│                                   knows about IPageAttachment.
├─ services/file-manager-service.ts Intent-named wrappers. WIRED calls hit real
│                                   Docmost endpoints; TODO calls are throwing stubs
│                                   documenting the server work needed.
├─ registry/
│   ├─ preview-registry.ts          FROZEN seam (mirrors base/registry/view-registry):
│   │                               register preview providers; resolve by predicate
│   │                               or typeGroup + priority.
│   └─ default-previews.tsx         image / pdf / text providers (reference impls).
├─ hooks/
│   ├─ use-file-manager.ts          The brain: data + nav (folder stack/breadcrumbs) +
│   │                               view/sort/filter + actions. Views stay dumb.
│   ├─ use-selection-model.ts       Multi-select w/ anchor+range, order-aware. Fully
│   │                               implemented; shared by list & grid.
│   └─ use-file-manager-keyboard.ts Arrows/shift-range/Home/End/Enter/Space/⌘A/Del/Esc.
└─ components/
    ├─ file-manager.tsx             SHELL — composes crumbs + toolbar + pane + details;
    │                               owns the selection model + keyboard controller.
    ├─ file-manager-toolbar.tsx     view toggle, sort, type filter, search, upload,
    │                               (disabled) new-folder seam.
    ├─ file-manager-breadcrumbs.tsx path navigator.
    ├─ file-manager-pane.tsx        list/grid switch; interaction hub; DnD seam.
    ├─ file-list-view.tsx           virtualized rows (@tanstack/react-virtual).
    ├─ file-grid-view.tsx           row-virtualized responsive tile grid.
    ├─ file-details-panel.tsx       preview (via registry) + metadata + quick actions.
    ├─ file-icon.tsx                type → Tabler icon + accent.
    └─ file-view-props.ts           shared renderer prop contract.
```

**Data flow:** `useFileManager` fetches attachments (page scope) → adapter builds
nodes + virtual folders → hook filters/sorts → shell owns one selection model +
keyboard controller → pane renders list or grid → details panel resolves a preview
from the registry. Swapping the data source (space scope, real folders) touches
only the hook + adapter; the UI is unchanged.

**Conventions followed:** Mantine v9, `react-i18next` (`useTranslation`), TanStack
Query + Virtual, `@tabler/icons-react`. No new dependencies. No `ee/` imports.

---

## Implemented (works today)
- Shell layout: breadcrumb + toolbar + virtualized pane + details/preview panel.
- Grid **and** list views, both virtualized (handles large collections).
- Selection model: single / ⌘-toggle / shift-range, order-aware.
- Keyboard nav: arrows (row hop in grid), shift-extend, Home/End, Enter (open),
  Space (toggle), ⌘/Ctrl-A (all), Delete, Escape.
- Sort (name/size/modified/type; pages then folders then files) and client-side
  search + type filter.
- **Unified navigation** over real pages + folders (`/files/browser`), breadcrumb
  stack carrying `(pageId, folderId)`.
- **Real folder operations** (`/files/folders/*`): new folder, rename folder,
  re-parent (move) folder, delete folder with **reparent | cascade** choice.
- **Move** files & folders — via the ⋯ / right-click "Move to…" folder-picker
  modal **and** drag-and-drop (`@atlaskit/pragmatic-drag-and-drop`): drag a node
  (or a multi-selection) onto a folder tile/row, an ancestor folder crumb, or the
  root crumb. `/files/move` for files, `/files/folders/update` for folders.
- **File actions:** upload (multi, into the current page+folder), rename, delete
  (bulk), download, copy-link. All via TanStack Query mutations with optimistic
  cache patches + invalidation (also refreshes the legacy `page-attachments`).
- Preview registry + image / pdf / text providers; details panel with metadata
  **and a file activity feed** (`/files/history`).
- Every mutation is optimistic where it matters (rename/delete/move patch the
  current level instantly, rollback on error); create/upload invalidate.

## Notes / deferred
- **Upload targets a page.** Docmost attachments belong to a page, so upload is
  enabled only inside a page context (page root or a folder within a page); at the
  pure space root the Upload button is disabled with a tooltip. New-folder works
  at any level (space folders use `scope: "space"`, page folders `scope: "page"`).
- **Pages are navigable, not editable here** — the browser organizes attachments;
  it never renames/moves/deletes wiki pages.
- **Editor embed (slash-command / Tiptap node): DEFERRED.** The space Files route
  is the delivered surface. `<FileManager>` is already embeddable
  (`showDetails={false}`, fixed `height`) to back an editor node later; wiring a
  slash-command/extension is a clean follow-up (see the reference
  `packages/editor/.../file-browser` pattern).
- **Server search/glob/recursive:** filtering is still client-side over the
  current level; a server search endpoint can replace it additively.
- **Legacy virtual-folder seam** (`buildNodes` / `directory` grouping in
  `attachment-adapter.ts`) is retained but unused by the live browser — kept as a
  fallback for a page-embed that has no `spaceId`.

---

## Docmost endpoints used (wired)
- `POST /files/page` — list page attachments (auto-paginated) → `listPageFiles`
- `POST /files/upload` — multipart upload (requires `pageId`) → `uploadPageFile(s)`
- `POST /files/rename` → `renameFile`
- `POST /files/delete` — soft delete → `deleteFile(s)`
- `POST /files/history` → `fileHistory`
- `POST /files/log-action` → `logFileAction`
- `GET /files/:id/:name` — stream/download URL via `getFileUrl` (in the adapter)

---

## What must sync from `integration/eng-2026-134-file-browser-desktop-wave`

That branch of Plane-DeepDive-Go is the user's authoritative target and is **not
checked out locally**; this framework was built from the older `c912b1b8`
reference (`apps/web/core/components/pages/file-browser/root.tsx` + the editor
`file-browser` extension). When eng-2026-134 is available, reconcile:

1. **Real folder model** — the reference already has `TFileFolder` + folder
   CRUD + a folder stack. Port the *server contract* (create/rename/delete/list,
   `parent` id, `child_count`/`file_count`) and replace the virtual-folder seam in
   `attachment-adapter.ts` + the TODO stubs in `file-manager-service.ts`. The eng
   branch likely has newer/renamed endpoints — take names from there.
2. **Move / drag-and-drop semantics** — desktop-wave implies richer DnD (move into
   folders, reorder). Port its move endpoint + drop-target rules into the pane's
   DnD seam.
3. **Scope switching (page ↔ project/space)** — reference `PageFileBrowser` toggles
   `source_scope` and lists project files + a page-node picker. Map "project" →
   Docmost **space**; wire `scope.spaceId` + `listSpaceFiles` to the eng equivalent.
4. **Server-side search / glob / type-group / recursive** — reference passes these
   as query params; eng-2026-134 may formalize them. Replace client filtering in
   `useFileManager` with the server call (`searchFiles`) once it exists.
5. **Audit / recent-activity panel** — reference renders a page-file audit feed.
   We already have `POST /files/history`; align the eng activity shape and add an
   activity tab to the details panel.
6. **Editor `file-browser` extension** — the reference ships a Tiptap node
   (`packages/editor/src/core/extensions/file-browser`) to embed a browser in a
   doc. Not built here; port against our editor extension conventions if desktop-wave
   keeps it. This framework's `<FileManager>` is embeddable (`showDetails={false}`,
   fixed `height`) to back such a node.

Everything above is isolated to the adapter, service, and hook — the shell,
selection model, keyboard, registry, and views should survive the sync unchanged.
