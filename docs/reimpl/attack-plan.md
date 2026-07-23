# Attack Plan — Clean-room Docmost fork to a working, publishable OSS build

## 0. Where we are (context)

We forked Docmost and are replacing its proprietary **Enterprise Edition** code with
clean-room implementations so the repo can be published (AGPL). Status:

- **Client**: 8 EE features reimplemented clean-room in `apps/client/src/features/*`
  (personal-space, api-key, audit, template, page-verification, page-permission,
  pdf-export, resolve-comment), integrated (`@/ee/*` → `@/features/*`), un-gated for
  OSS, and the app **builds + runs** (port 8471). Similarity-audited clean.
- **Discovery (the reason for this plan):** the clean-room work was **client-only**.
  Probing the live server shows **half the features have no server** — their EE
  server code was in the empty `docmost/ee` submodule and the specs inferred routes:

  | Feature | Server routes | Action |
  |---|---|---|
  | api-key, audit, template, resolve-comment | ✅ exist | none |
  | page-permission | ❌ all 404 | build server (WP-1, in flight) |
  | personal-space | ❌ 404 | build server (WP-2, in flight) |
  | page-verification | ⚠️ read ok, actions 404 | build actions (WP-3, in flight) |
  | pdf-export | ❌ server render 404 | build **proper server-side** PDF (WP-4) |

  DB tables for all of these already exist (migrations present) — so the work is
  "expose the existing tables via clean-room controllers/services."

## 1. Goal

A **fully-functional, clean-room, publishable** self-hosted Docmost fork: every
in-scope feature works end-to-end, no proprietary code in git history, builds from a
clean checkout, pushed to a Mainkill1-owned repo under AGPL with attribution.

## 2. Principles (apply to every work package)

- **Clean-room / Chinese wall:** implementers work from behavior specs + our own
  code + existing OSS-core patterns; they do NOT read `apps/*/src/ee/`,
  `packages/base-formula/`, or any `docmost-upstream` path. Server work reads only
  the DB schema, the client contract, and the AGPL-core patterns.
- **Modular:** each feature is a self-contained module (client `features/<f>`,
  server `core/<f>`). Register via one line in the shared module — that registration
  is a **serial** coordination point.
- **Validation-gated:** nothing is "done" until its acceptance check passes (§5).
- **Parallel where disjoint, serial on shared files:** the shared files are
  `apps/client/src/App.tsx`, `apps/server/src/**/app|core.module.ts`,
  `components/settings/settings-queries.tsx`, `page-header-menu.tsx`. Workers touch
  only their own module and **report** shared-file edits for the orchestrator to apply.

## 3. Work packages (splittable across workers)

| WP | Title | Parallel? | Depends on | Status |
|---|---|---|---|---|
| WP-1 | Server: page-permission (7 routes) | ✅ own module | — | in flight |
| WP-2 | Server: personal-space (2 routes) | ✅ own module | — | in flight |
| WP-3 | Server: page-verification actions (7 routes) | ✅ own module | — | in flight |
| WP-4 | Server: pdf-export render/download | ✅ own module | — | deferred |
| WP-5 | Register modules + green build | serial (orchestrator) | WP-1..4 | pending |
| WP-6 | Wire settings routes (verified-pages, workspace-api-keys) | serial-ish | WP-3, WP-1 | pending |
| WP-7 | Client polish (dead links, error states, placeholders) | ✅ | — | ~done |
| WP-8 | End-to-end validation harness | ✅ | WP-5 | pending |
| WP-9 | base + base-formula (database/grid/kanban + formula) | ✅ own team | — | separate sub-project |
| WP-10 | Publishable-build cleanup (strip proprietary from Dockerfile+imports) | serial | WP-9 decision | pending |
| WP-11 | Forgejo/GitHub publish (AGPL, secret-scan) | serial | WP-8, WP-10 | pending |

### WP-1 · Server: page-permission  *(in flight)*
- **Goal:** `/pages/{permission-info,restrict,remove-restriction,add-permission,remove-permission,update-permission,permissions}` live against `page_access`/`page_permissions`.
- **Impl:** `core/page-permission/` module; derive `canManage` from space membership/page authz; inheritance by walking `parentPageId`.
- **Validate:** each route returns 401 (not 404) unauth'd; logged-in, Share panel loads, restrict/add/remove/update work; audit diff vs upstream stays low (client already clean).

### WP-2 · Server: personal-space  *(in flight)*
- **Goal:** `/personal-space/{info,create}` delegating to the existing `space.service` `isPersonal` path (one per user).
- **Validate:** route 401 not 404; "Create personal space" from the "Yours" menu creates and navigates.

### WP-3 · Server: page-verification actions  *(in flight)*
- **Goal:** `/pages/{verify,create-verification,update-verification,delete-verification,submit-for-approval,reject-approval,mark-obsolete}` against `page_verifications` (read `verification-info` already exists).
- **Validate:** route 401 not 404; verify/approve/obsolete flow drives the badge states.

### WP-4 · Server: pdf-export render  *(in flight — proper server-side)*
- **Goal:** a **real server-side PDF** for `/pdf-export/{render,download}` — the server
  renders the page (headless/print-service of the `/pdf-render/:pageId` route, or the
  existing conversion service) into a correctly-formatted, themed PDF, delivered as an
  async file-task with a download token. **No client-"print" fallback** — server-side,
  done properly.
- **Validate:** requesting export produces a correct, well-formatted PDF download,
  including images, code blocks, and theme styling.

### WP-5 · Register + build  *(orchestrator, serial)*
- Register WP-1..3 modules in the server root/core module (collect the one-line registrations the agents report). `docker compose -f docker-compose.independent.yml up -d --build --force-recreate`; fix type/build errors; confirm green.

### WP-6 · Wire settings routes
- Replace `LocalUnavailable` for **reimplemented** features only: `settings/verifications` → `VerifiedPagesList` (needs a verified-pages LIST endpoint — add in WP-3 or WP-6), `settings/api-keys` → `WorkspaceApiKeys`. Leave genuinely-stripped routes (ai, base, security, mfa, scim, billing, cloud, license) as `LocalUnavailable`.
- **Validate:** those settings pages render real UI; stripped ones still show the placeholder.

### WP-7 · Client polish  *(~done)*
- Done: removed "Open Plane"; removed dead "Read the API documentation" link; added error state to `PageAccessPanel` (no more infinite spinner). Remaining: sweep other features for dead links / broken empty states.

### WP-8 · Validation harness
- Script: via API, register first user + workspace, create a space + page, then exercise each feature's endpoints (expect 2xx) and record a pass/fail table. Gives repeatable proof beyond "build is green."

### WP-9 · base + base-formula  *(separate sub-project, XL)*
- 164 client files + server + the `base-formula` formula engine. Its own spec→cleanroom→audit cycle. Until done, `/base/*` stays `LocalUnavailable`.

### WP-10 · Publishable-build cleanup
- Remove `base-formula` COPY from the Dockerfile and stub/remove stripped-feature imports so the repo builds from a **clean checkout** (no on-disk `ee/`). Verify by building from a fresh `git clone` of `cleanroom/ee-reimpl`.

### WP-11 · Publish
- New Forgejo repo (NOT `main/internal-wiki` = Plane), AGPL license + upstream attribution, secret scan via `mains-github`, push `cleanroom/ee-reimpl`.

## 4. Suggested worker allocation
- **4 server workers** → WP-1/2/3/4 (3 already running).
- **1 client worker** → WP-6 + WP-7 sweep.
- **1 validation worker** → WP-8.
- **base team** → WP-9 (own multi-week track).
- **orchestrator (me)** → WP-5 registration+build, WP-10, WP-11, and applying all reported shared-file edits serially.

## 5. Acceptance gates (definition of done)
1. `tsc` + docker build green.
2. Every in-scope feature endpoint returns 2xx for a valid authed request (WP-8 harness).
3. Each reimplemented module's similarity vs upstream stays clean (substantive-overlap metric, contract-only residue).
4. No proprietary EE code in git history; repo builds from a clean checkout (WP-10).
5. UI: Share, personal-space, verification, templates, api-keys, audit, pdf(print), comments all work when clicked.
