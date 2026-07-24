# Docmost OSS — a fully-open, performance-tuned fork of Docmost

An open-source collaborative wiki and documentation platform. This is a **clean-room, fully
open-source overhaul** of [Docmost](https://github.com/docmost/docmost): every capability that
upstream reserves for its paid **Enterprise Edition** has been **independently reimplemented
under the AGPL-3.0**, a Notion/Airtable-style **Bases** (structured database) feature has been
added, and the stack has been tuned for a **low memory footprint** — it idles in **roughly half
the memory of upstream Docmost** while doing *more* (see [Performance](#performance)).

> **Relationship to upstream.** This project is a fork of Docmost (AGPL-3.0) and keeps that
> license. The AGPL-licensed *core* of Docmost is reused and attributed (see [NOTICE](./NOTICE)).
> Docmost's proprietary *Enterprise Edition* code is **not** used, shipped, or distributed here —
> those features were rebuilt from behavioral specifications in a clean-room process (see
> [`docs/reimpl/`](./docs/reimpl/) and [`docs/AGPL-COMPLIANCE.md`](./docs/AGPL-COMPLIANCE.md)).
> "Docmost" is a trademark of Docmost, Inc.; this fork is not affiliated with or endorsed by them.

---

## Why this fork exists

Upstream Docmost is AGPL at the core but gates a meaningful set of capabilities behind a
proprietary Enterprise license (page permissions, audit log, API keys, page verification,
templates, personal spaces, comment resolution, server-side PDF export, and the Bases database
feature). This fork's goal: **a single, fully-open build with none of those gates**, plus a
deliberate bias toward **low memory usage** so it runs comfortably on a small self-hosted server.

## What we did (the overhaul)

This was a large, multi-phase effort:

- **Clean-room reimplemented 8 Enterprise features** as first-class AGPL modules — personal
  spaces, API keys, audit log, templates, comment resolution, page verification, page
  permissions, and **server-side PDF export** (real Gotenberg rendering via an async job queue,
  not a browser "print"). No proprietary code was copied; each was rebuilt from a behavior spec,
  similarity-audited, and reimplemented with differentiated UX.
- **Built the Bases feature from scratch** — a Notion/Airtable-style structured database on wiki
  pages: table & kanban views, **17 field types**, a nested AND/OR filter builder, local-first
  per-user view drafts, realtime sync, property type-conversion, CSV export, and a **from-scratch
  formula engine** (tokenizer → parser → resolver → type-checker → evaluator, with a dependency
  graph and DoS guards). See [`docs/reimpl/base-v2-plan.md`](./docs/reimpl/base-v2-plan.md).
- **Ungated everything** — removed the enterprise/plan checks so all of the above (plus public
  page sharing) work in a plain self-hosted deployment, with no license key or subscription.
- **Self-host quality-of-life** — a multi-theme visual system (with a hidden easter-egg theme 🍗),
  base-aware search (results surface tables/boards with creator + last-editor + dates), a
  full-width sidebar, and **email-less invites**: since many self-hosters have no SMTP, admins can
  generate an **expiring, single-use join link** at a chosen role — including a link with *no
  email at all*, where the joiner supplies their own email at signup.
- **A full file browser** — a smooth, desktop-style file manager mounted per space (a "Files"
  entry in the sidebar). It adds a **real folder hierarchy** on top of Docmost's attachments,
  adapted to Docmost's model so that **pages act as folders** and you can create real
  **folders inside a page** to organize its files. Create/rename/**move (menu + drag-and-drop)**/
  delete folders, upload into the current page or folder, a virtualized list/grid with keyboard
  navigation, a preview panel, and a per-file **activity feed**. Server-side folders keep a
  materialized path (renames cascade), with cycle-guarding and per-space/page permissions.
- **Tuned for memory** — the Bases engine pushes filtering/sorting/grouping **into Postgres** and
  paginates with **keyset cursors**, so large tables render in near-constant application memory.

## How this differs from upstream Docmost

| Area | Upstream Docmost | This fork |
|---|---|---|
| Enterprise features | Proprietary EE license; paid subscription | **Reimplemented under AGPL-3.0, no gate** |
| Bases (databases) | Enterprise-only | **Included**, clean-room, SQL-pushdown design |
| Public page sharing | Gated in the surfaced UI | **Available** in self-hosted builds |
| File management | Flat page attachments | **File browser** with folders (pages-as-folders + folders-in-a-page), move/DnD |
| Invites without email | Requires SMTP | **Expiring single-use join link** (no email) |
| Themes | Light/Dark | **Multiple visual themes** (+ hidden easter egg) |
| Idle memory footprint | **≈ 410 MiB** (measured) | **≈ 210 MiB** (measured) |
| License of the whole build | AGPL core + proprietary EE | **100% AGPL-3.0, redistributable** |

---

## Performance

Performance was a first-class goal. The headline design choices keep the **application process
small** even under load: structured-table queries compile to SQL and run inside Postgres,
pagination is keyset-based (no `OFFSET` walks), and formula recompute is bounded to only the
affected cells.

### Methodology

- **Environment:** single-node Docker Compose (app + Postgres + Redis, + Gotenberg for PDF) on one
  Linux host (WSL2). The comparison builds **upstream Docmost v0.95.0 from its GitHub source** and
  runs it in an identical isolated stack. Numbers are representative of a modest self-hosted box —
  reproduce with the scripts in `bench/` on your own hardware.
- **Sampling:** each API action is run **5 repeats × 30 iterations**; the table reports the mean of
  the per-repeat means. Memory is the app container's RSS, sampled 5× and averaged, at idle
  steady-state. Our query numbers are taken against a **seeded 10,000-row Base**, not a toy table.

### Head-to-head vs upstream Docmost 0.95.0

Same version, same host, same isolated stack shape. Memory is idle steady-state RSS of the app
container:

| Metric | Upstream Docmost 0.95.0 | **This fork** | Result |
|---|--:|--:|:--|
| **App memory (idle RSS)** | ~410 MiB | **~210 MiB** | **≈ 2× lighter** |
| `pages/create` | 8.37 ms | 9.26 ms | comparable |
| `pages/info` (get) | 3.98 ms | 4.79 ms | comparable |
| `spaces` list | 5.14 ms | 5.58 ms | comparable |
| `search` (full-text) | 4.84 ms | 9.46 ms | ours richer* |

\* Our search is intentionally heavier: results now carry `isBase` plus resolved **creator** and
**last-editor** and timestamps (so tables/boards are findable with edit metadata) — a deliberate
feature tradeoff, still under 10 ms. The core CRUD paths are on par with upstream; the **memory
footprint is roughly half**, and this fork carries the entire Bases feature (below) that upstream's
open build does not.

> The memory gap is the story: this fork does **more** than upstream (it ships Bases and all the
> reimplemented Enterprise features in one AGPL build) while idling in **about half the RAM**,
> because the build is production-only, de-EE'd, and the heavy new feature streams from the DB
> rather than resident memory.

### Bases engine (this fork only — upstream's open build has no Bases API)

Measured against a **10,000-row Base** (5× averaged):

| Action | Avg | Note |
|---|--:|:--|
| `bases/rows` — list a keyset page of 10,000 rows | **5.84 ms** | **constant** w.r.t. table depth (no `OFFSET`) |
| `bases/rows` — **filter** `Score ≥ 5000` | 17.18 ms | compiled to a parameterized SQL `WHERE` |
| `bases/rows` — **sort** desc | 31.14 ms | compiled to `ORDER BY` |
| `bases/info` (schema + views + permissions) | 6.12 ms | |
| **App memory serving the 10k-row Base** | idle 227.9 → peak **241.2 MiB** | **+13 MiB** to serve 10k rows |

Serving a 10,000-row structured table cost **~13 MiB** of additional application memory, because
rows are filtered/sorted in the database and streamed one keyset page at a time — the app never
materializes the table.

### What to look at if you care about performance

- **Idle RSS** of the app container (~210 MiB) — the whole point is that it stays small.
- **`bases/rows` latency vs. row count** — seed more rows in `bench/benchmark.py`; list
  latency stays flat (keyset) while memory barely moves.
- **The filter/sort SQL** — every view render is one indexed query returning one page; nothing is
  loaded into app RAM to filter or sort.
- **`auth/login` is deliberately ~180 ms** — that's bcrypt password hashing (a security control),
  not overhead; do not "optimize" it away.

---

## License & attribution

- **License:** [GNU AGPL-3.0](./LICENSE) for the entire build. You may run, modify, and
  redistribute it under those terms; if you run a modified version as a network service, the AGPL
  requires you to offer users the corresponding source.
- **Based on:** [Docmost](https://github.com/docmost/docmost) (AGPL-3.0). Upstream copyright and
  attribution are preserved in [NOTICE](./NOTICE). This fork contains **no** Docmost Enterprise
  Edition code — see [`docs/AGPL-COMPLIANCE.md`](./docs/AGPL-COMPLIANCE.md) for the compliance
  report and [`docs/reimpl/`](./docs/reimpl/) for the clean-room process and specs.

## Build & run

pnpm workspace (NestJS server + React/Vite client):

```bash
pnpm install
pnpm build            # tsc + vite (client) and nest build (server)
```

A Docker image is provided (`Dockerfile`); the gitignored `ee/` trees are excluded from the image
by `.dockerignore`, so the container is clean-room by construction. To reproduce the benchmarks,
bring the app up with Postgres + Redis (+ optional Gotenberg) and run `bench/benchmark.py`
(this fork) and `bench/compare_bench.py` (head-to-head vs an upstream build).
