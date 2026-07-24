# Bases (v2) — Execution Plan & Architecture Decision

Clean-room reimplementation of the "Bases" feature (Notion/Airtable-style structured
databases on wiki pages). This is the deferred v2 sub-project; v1 (8 EE features) is
published as `main/docmost-oss`. Read alongside `base-spec.md` (behavioral spec) and
`base-synthesis.md` (competitive design input).

## 0. Provenance finding — what is AGPL-core vs EE-proprietary

Upstream Docmost splits the base feature across two licenses. **Files under `ee/` are
proprietary (Docmost Enterprise License); everything else is AGPL.** Verified against the
`docmost-upstream` clone:

| Piece | Upstream location | License | Our action |
|---|---|---|---|
| DB migration (3 tables + page flags + SQL cell/patch fns) | `apps/server/src/database/migrations/…-bases.ts` | **AGPL** | **Keep verbatim** — already tracked (baseline `b5a0a4e`), lawful in our AGPL fork |
| `base-embed` editor node (Tiptap) | `apps/client/src/features/editor/components/base-embed/` | **AGPL** | **Keep verbatim** — already tracked |
| `base-realtime.bridge.ts` (no-op WS bridge) | `apps/server/src/ws/` | **AGPL** | **Keep** — replace no-op with real service in Unit I |
| Formula engine | `packages/base-formula` | **EE (proprietary)** | **Clean-room** (Unit B) — our current file is a stub |
| Base UI (~139 files) | `apps/client/src/ee/base` | **EE (proprietary)** | **Clean-room** → `apps/client/src/features/base/` |
| Base REST controllers/services | private `docmost/ee` server repo (absent even in clone) | **EE (proprietary)** | **Build fresh** — no upstream to diff against |

The migration being byte-identical to upstream is **not** a clean-room violation: it is AGPL
core, and our whole repo is AGPL with upstream attributed. This means **Work Unit A's data
model already exists lawfully** — we build the server/client/engine on top of it.

## Clean-room wall (implementers)

Implementer agents may read: this plan, `base-spec.md`, `base-synthesis.md`, the frozen
contract (`apps/client/src/features/base/types/base.types.ts`), the **AGPL** migration and
`base-embed`, and our own already-built server modules (page-permission, personal-space) for
NestJS/Kysely convention. Implementers may **NOT** read: `apps/client/src/ee/**` (on-disk,
gitignored, proprietary), the `docmost-upstream` scratch clone, or any upstream
`packages/base-formula` source. Spec-derived contracts only.

## 1. Architecture decision

**Build on the existing AGPL JSONB-cells schema; adopt the synthesis's performance
disciplines that fit it. Reject the synthesis's per-base-DDL "real typed columns" model.**

- **Storage:** rows are `base_rows.cells` JSONB keyed by short property id; schema is
  `base_properties`; presentation is `base_views.config`. (This is what the AGPL migration +
  `base-embed` already assume. Using it costs nothing and is lawful.)
- **Low-memory SQL push-down (the synthesis's core goal, achieved on JSONB):** filter/sort
  run *in Postgres* via the migration's `IMMUTABLE` coercion functions
  (`base_cell_text/_numeric/_timestamptz/_bool/_array`). A view render is one indexed query
  returning one page — the app never materializes the table.
- **Keyset pagination everywhere** on `(position COLLATE "C", id)` (or the sort key + id).
  `LIMIT/OFFSET` is banned in the row path. Indexes already exist in the migration.
- **Bounded formula recompute:** dependency graph (Unit B) → recompute only affected formula
  cells of affected rows as targeted `UPDATE`s; never a full-table sweep.
- **Rejected:** synthesis §5's "modest set of physical tables with provisioned typed columns
  via batched DDL." It throws away the free AGPL schema, adds DDL-churn/catalog risk, and the
  JSONB + immutable-coercion path already delivers the SQL-pushdown low-memory win.
- **Scope:** honor the spec's 17 property types and `table` + `kanban` views (calendar stays
  an unbuilt union member, as upstream). This keeps the wire contract aligned with the AGPL
  `base-embed` and the reconstructed EE service layer, minimizing integration surprises.

## 2. Frozen wire contract

`apps/client/src/features/base/types/base.types.ts` is the single source of truth (server
mirrors it as DTOs). Hard AGPL constraint from `base-embed`: `POST /bases/create` accepts
`{ parentPageId, template? }` and returns `{ id }`. All other endpoints per `base-spec.md §5`.
Endpoints are POST under `/bases/*` (POST for reads too), mutations carry optional `requestId`
(idempotency + realtime echo-suppression), ordering is fractional-index `position` strings,
row listing is cursor/keyset-paginated and ships a `references` side-table (users, pages).

## 3. Work units & sequencing

Foundation gates the rest. Fan out only after A's contract + B compile.

| Unit | Scope | Depends on | Parallel? |
|---|---|---|---|
| **A** | Base server module: `/bases`, `/bases/properties/*`, `/bases/rows/*`, `/bases/views/*`; JSONB filter/sort engine; keyset pagination; fractional-index ordering; CASL permissions; `references` resolver | AGPL schema + frozen contract | critical path |
| **B** | `base-formula` package (real engine): tokenizer→parser→resolver→typecheck→evaluator, dependency graph, function registry, DoS guards, decimal `number` module | spec §4 only (standalone) | ‖ with A |
| **C** | Formula recompute integration: BullMQ job over graph eval-order, schema-version bump, WS recompute events | A + B | after A,B |
| **D** | Table/grid view (TanStack Table): cell nav, col resize/reorder, row reorder/select/bulk-delete, virtualization, row-detail modal | A + F | ‖ after A |
| **E** | Kanban view: group-by-choice, card/column DnD, lane collapse/order, counts, card faces | A + F | ‖ after A |
| **F** | Field types (per-cluster): text/longText/url/email; number; select/status/multiSelect+choices; date; person; page; file; checkbox; formula cell; system read-only | A (registry pattern) | ‖ many |
| **G** | Views config & drafts: nested AND/OR filter builder, sort config, col visibility/order, view tabs, local-first per-view drafts + save/discard banner | A + F | ‖ after A |
| **H** | Property type-conversion pipeline: pending-type staging, background cell-rewrite job, conversion UX, completion signal | A + F | after A,F |
| **I** | Realtime: replace `base-realtime.bridge` no-op with real subscribe/fan-out; client socket hook reconciling into query caches w/ requestId echo-suppression | A | after A |
| **J** | Peripheral: CSV export, page→base conversion + templates, `/base/:pageId` route + space-tree integration (un-gate the EE placeholder), embedded-mode wiring | A | after A |

**Order:** A + B (now, parallel) → D/E/F/G fan out → C/H/I/J. Un-gate `/base/:pageId` from
`LocalUnavailable` only when D+F+A round-trip on the live stack.

## 4. Status log

- 2026-07-23: plan written; branch `feature/base-v2` off `cleanroom/ee-reimpl`; provenance
  finding recorded; architecture decided (JSONB + SQL-pushdown, reject per-base DDL).
</content>
</invoke>
