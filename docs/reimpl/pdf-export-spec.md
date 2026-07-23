# pdf-export — behavior-only spec

Clean-room behavior reference for "export a page to PDF." Records observable
behavior and interfaces only. No source, no structure, no upstream identifiers
beyond unavoidable route/field names.

Scope note: this feature covers producing a PDF of a wiki page. Two distinct
mechanisms exist and should not be confused with each other or with unrelated
PDF handling:

- **Client-side print-to-PDF** — always available; uses the browser's own print
  pipeline. Present in the open-tier client today.
- **Server-rendered PDF export** — an entitlement-gated capability that produces
  a real PDF file server-side by rendering the page in a headless browser and
  capturing it. This is the feature the render route and render endpoint below
  exist to support.

Out of scope (do not conflate): embedding/uploading a PDF *attachment* into a
page, and importing a PDF *into* a page. Those are separate features that merely
share the word "pdf."

---

## 1. Purpose & user-facing behavior

A user viewing a page wants a portable, print-faithful PDF of that page's
rendered content (its title plus the formatted body), suitable for sharing or
archiving outside the wiki.

Two levels of fidelity:

| Mechanism | What the user gets | Availability |
|---|---|---|
| Print-to-PDF | Browser print dialog opens for the current page; the user chooses "Save as PDF" (or a printer). Output fidelity depends on the browser. | Always. |
| Server-rendered export | The server renders the page in a clean, read-only layout and returns a downloadable `.pdf` file with consistent formatting independent of the viewer's browser/screen. | Only when the workspace is entitled to the PDF-export capability. |

The server-rendered path renders the *same* content the reader sees, but in a
print-optimized, non-interactive form: no editing chrome, table controls, or
live collaboration affordances — just the title and body laid out for paper.

---

## 2. UI/UX flow

### Print-to-PDF (baseline)

1. From the page's action ("more") menu, the user selects a "Print PDF" item.
2. The client waits a brief moment (long enough for layout to settle) and then
   invokes the browser's native print flow for the current document.
3. The user completes export through the browser/OS print dialog.

No network request, no server involvement, no progress indicator. Result is
whatever the print dialog produces.

### Server-rendered export (entitlement-gated)

Conceptual flow (the exact trigger surface is a design decision for the
reimplementation; the observable contract is the async task + download):

1. User requests a PDF export of a page.
2. The request is accepted and processed asynchronously (it is queued as a
   background task, keyed to a "file task" record). The user is not blocked
   waiting for rendering.
3. Server-side, a headless browser loads a dedicated, minimal render route for
   that page (see §2a) and captures the rendered result as a PDF.
4. The produced file is stored and the task is marked complete; failures mark
   the task failed with an error message.
5. The user (client) learns the task has completed and downloads the resulting
   `.pdf` via a short-lived, single-purpose download link.
6. Stored export files are retained for a bounded window (~24 hours) and then
   removed by a periodic cleanup task; the completed file is deliberately *not*
   deleted immediately on task completion so it remains downloadable during the
   retention window.

Progress/result signalling to the user is via the file-task record's status
(queued → processing → success/failed) plus an error message on failure.

### 2a. The internal render route

The server-rendered path depends on a dedicated client route whose only job is
to render one page's content in isolation so a headless browser can capture it:

- Route pattern: `/pdf-render/:pageId`, with a `token` supplied as a query-string
  parameter (`?token=…`).
- This route is not part of normal user navigation. It is loaded programmatically
  by the server's headless renderer, authenticated by the token rather than by a
  logged-in session.
- The page renders only the title and body in a centered, fixed-width, zero-padding
  container sized for print. It sets the browser document title to the page's
  title (so the captured PDF carries a sensible name).
- Rendering uses the read-only viewer in "print mode": non-editable, content
  rendered immediately (no async hydration race), and interactive table helpers
  (header pinning, click-to-sort) suppressed so nothing is clickable or sticky
  in the output.
- Failure states render a plain text message: missing identifiers ("Missing page
  ID or token") or a fetch/HTTP failure (the error text). Before data arrives the
  route renders nothing (blank), so the headless capture must wait for content.

---

## 3. HTTP API consumed

### 3.1 Render endpoint (consumed by the internal render route)

| Field | Value |
|---|---|
| Method | POST |
| Path | `/api/pdf-export/render` |
| Auth | The `token` in the request body (a short-lived render token), not a session cookie/header. |
| Request content type | `application/json` |
| Request body | `{ "pageId": string, "token": string }` |
| Success response | JSON envelope `{ "data": { "pageId": string, "title": string, "content": <page body> } }` |
| Failure | Non-2xx HTTP status; the render route treats any non-OK response as an error and shows the status/message. |

`content` is the page body in the wiki's rich-content document form (the same
structured document the read-only viewer consumes) — not HTML or Markdown.

### 3.2 Export trigger + download (server-rendered path)

The trigger and download endpoints are gated behind the enterprise module and
are not observable in the open code; the reimplementation defines their exact
shapes. The observable contract that must hold:

- Triggering an export creates/uses a **file-task** record and enqueues a
  background PDF-export job keyed by that task id.
- Completion is discoverable via the file-task's status.
- Download is authorized by a **separate, longer-lived, single-purpose download
  token** scoped to the file-task (distinct from the render token; see §5).
- The downloaded response is delivered as a file attachment (an appropriate PDF
  content type and a `Content-Disposition: attachment` with a filename derived
  from the page title). This mirrors how the existing page/space export endpoints
  return files (`Content-Type` + attachment disposition, filename sanitized from
  the page title and URL-encoded).

### 3.3 Relationship to the generic export endpoint

A separate, already-present endpoint exports a page to non-PDF formats and must
not be confused with PDF export:

| Method | Path | Body (relevant fields) | Returns |
|---|---|---|---|
| POST | `pages/export` | `pageId`, `format` (`html`\|`markdown`), `includeChildren?`, `includeAttachments?` | A single file (html/markdown) or a `.zip` (when children/attachments bundled), as an attachment download. |

PDF is **not** one of that endpoint's formats. PDF export is its own mechanism.
The reimplementation may choose to surface PDF alongside those formats in the UI,
but the transport is the render-and-capture flow above, not this endpoint.

---

## 4. Client data shapes

Render-route local model (the shape the render endpoint returns inside `data`):

| Field | Type | Meaning |
|---|---|---|
| `pageId` | string | Id of the page being rendered. |
| `title` | string | Page title; also used as the browser document title. |
| `content` | structured document | Page body in the viewer's rich-content format. |

Render request:

| Field | Type | Meaning |
|---|---|---|
| `pageId` | string | Page to render. |
| `token` | string | Short-lived render token authorizing this render. |

File-task record (async export bookkeeping — fields observed in use):

| Field | Type | Meaning |
|---|---|---|
| task id | string | Key for the export job and download token. |
| `status` | enum | e.g. queued/processing → `success`/`failed`. |
| `errorMessage` | string | Populated on failure with the failure reason. |
| `updatedAt` | timestamp | Last state change. |
| file path / stored location | string | Where the produced PDF is stored during retention. |

---

## 5. Permissions

- **Print-to-PDF** requires only that the user can view the page (it prints what
  is already on screen). No special entitlement.
- **Server-rendered export** is gated by a workspace **capability/feature flag**
  for PDF export (an entitlement, string key `export:pdf`). Without it, the
  server-rendered path is unavailable; the UI should present it as an
  enterprise/upgrade-gated option rather than performing it.
- **Page-level access**: exporting a page must be limited to users who may view
  that page (the same view-permission check the generic page-export path applies
  before producing output). Do not allow an export to reveal content the
  requester could not otherwise read.
- **Tokens** (both scoped to the workspace, verified by type):
  - *Render token* — authorizes a single page render; very short-lived (on the
    order of ~60 seconds). Carries the target page id and workspace; its type is
    checked so it cannot be substituted for another token kind. Passed to the
    render route via query string and forwarded in the render request body.
  - *Download token* — authorizes downloading one finished export file; longer
    lived (on the order of ~1 hour). Carries the file-task id and workspace.
  - The two are distinct types and are not interchangeable; each is validated to
    match its expected type. This lets the render step be authorized without
    handing out a durable, reusable credential, and lets download links expire
    independently of the render window.
- **Audit**: a page export should emit an audit event (page-exported) capturing
  at least page title, chosen format, and the include-children/attachments flags,
  consistent with existing export auditing.

---

## 6. Integration points in our client

- **Page action ("more") menu** in the page header: today it contains a "Print PDF"
  item (browser print) alongside the generic "Export" item (which opens the export
  modal for html/markdown/docx). The server-rendered PDF option, when entitled,
  belongs in this same neighborhood — either as an additional menu item or as an
  additional format inside the existing export modal.
- **Export modal**: the shared page/space export modal already presents a format
  selector and include-subpages / include-attachments toggles, and already knows
  how to gray out and badge entitlement-gated formats (e.g. an "Enterprise" badge
  with an upgrade tooltip on a disabled option). PDF, if surfaced here, should
  follow that same entitlement-gating pattern.
- **Routing**: a dedicated lazy-loaded route `/pdf-render/:pageId` renders the
  isolated print view; it must be registered but kept out of normal navigation.
- **Read-only viewer**: the render view reuses the existing read-only page viewer
  with a `printMode` flag; the viewer already supports that flag to strip
  interactive table helpers. No new rendering engine is needed.
- **Background task infrastructure**: the export runs on the existing file-task
  queue/worker used for imports, with dedicated job kinds for "render+store PDF"
  and "cleanup expired exports," and reuses the storage service for persisting and
  deleting the produced file.

---

## 7. Edge cases

- **Large / long pages**: rendering happens off the user's thread (queued task),
  so long documents don't block the UI. The render route renders content
  immediately (no lazy hydration) and the capture must wait until content is
  present (the route is blank until data loads) so nothing is captured early.
- **Images & embedded media**: the capture must wait for content (and its media)
  to be laid out before printing; the print-mode layout uses a fixed print width
  so wide media and tables are constrained to the page. Table interaction helpers
  are disabled so no controls appear in the output.
- **Missing/invalid inputs**: the render route shows "Missing page ID or token"
  when either is absent, and surfaces the HTTP status/error text on a failed
  render request. It renders nothing while loading.
- **Expired tokens**: render tokens expire in ~60s and download tokens in ~1h;
  after expiry the respective operation must be re-initiated. A token of the wrong
  type is rejected.
- **Deleted / inaccessible page**: a page that is deleted or that the requester
  cannot view must not export (treated as not-found / forbidden, matching the
  generic export path's pre-checks).
- **Export failures**: on render/capture failure the file-task is marked failed
  with the failure reason recorded, so the client can report it rather than hang.
- **Retention window**: completed exports remain downloadable only for the bounded
  retention window (~24h); a periodic cleanup removes expired files. The file is
  intentionally kept (not deleted) at task completion so the download link works
  during that window. A download attempted after cleanup must fail gracefully and
  require re-export.
- **Filename**: the downloaded file's name derives from the page title, sanitized
  (spaces preserved) and URL-encoded, with a `.pdf` extension; an untitled page
  falls back to a default name.
