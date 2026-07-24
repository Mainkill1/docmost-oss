# File Manager (PARTIAL / FRAMEWORK)

A "smooth as butter" file-browser scaffold for the internal-wiki Docmost fork,
adapted to Docmost's flat, page-scoped attachment model. **This is a foundation,
not a finished feature.** It compiles clean, renders, navigates, selects, sorts,
filters, previews, uploads/renames/deletes real files — and marks every
capability Docmost's backend can't yet satisfy as an explicit TODO seam.

> Not wired to any route. Host it with `<FileManager scope={{ pageId }} />`.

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

## Implemented vs TODO

### Implemented (works today)
- Shell layout: breadcrumb + toolbar + virtualized pane + details/preview panel.
- Grid **and** list views, both virtualized (handles large collections).
- Selection model: single / ⌘-toggle / shift-range, order-aware.
- Keyboard nav: arrows (row hop in grid), shift-extend, Home/End, Enter (open),
  Space (toggle), ⌘/Ctrl-A (all), Delete, Escape.
- Sort (name/size/modified/type, folders first) and client-side search + type filter.
- Virtual-folder navigation (breadcrumb stack) from Docmost's `directory` grouping.
- Preview registry + image / pdf / text providers; details panel with metadata.
- **Real, wired file actions:** list, upload (multi), rename, delete (bulk),
  download, copy-link — all against existing Docmost endpoints, with query
  invalidation that also refreshes the legacy `page-attachments` list.

### TODO — needs NEW server endpoints (throwing stubs in the service)
| Capability | Stub | Why |
|---|---|---|
| Create folder | `createFolder` | Docmost attachments are flat; no folder table/column. |
| Rename folder | `renameFolder` | ″ |
| Delete folder | `deleteFolder` | ″ (cascade/reparent policy TBD) |
| Move node(s) | `moveNodes` | needs a `folderId` column + `POST /files/move`. DnD target seam exists. |
| Folder children | `listFolderChildren` | real hierarchy + paging. |
| Space-scoped library | `listSpaceFiles` | cross-page space files; `scope.spaceId` reserved but unwired. |
| Server search/glob/recursive | `searchFiles` | today filtering is client-side only. |

### Partial / stubbed UX
- **New-folder toolbar button** renders **disabled** (visible seam) until folders land.
- **Drag-and-drop** (marquee drag-select + drag-onto-folder to move): the selection
  model + node geometry are in place; `pragmatic-drag-and-drop` wiring is a documented
  TODO in `file-manager-pane.tsx`.
- **Text preview** fetches file content with a 256 KB guardrail; a richer
  code/office/lightbox provider can register at higher priority.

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
