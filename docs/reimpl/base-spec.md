# Bases — Architecture & Behavior Spec (clean-room)

Read-only behavioral spec extracted to enable an independent reimplementation of
the "bases" feature (a Notion/Airtable-style structured-database feature layered
on top of wiki pages). This document records data model, capabilities, and
interface surface only — no source code, structure, or naming is reproduced.

Scope observed on disk: ~139 client files under the base feature directory, a
standalone formula-engine package (`base-formula`), a single DB migration
defining all base tables, and a websocket bridge. The enterprise server module
that implements the REST controllers and realtime service is **not bundled in
this build** (it is loaded dynamically and absent here); its interface is
reconstructed from the client service layer, the migration, and the WS bridge.

---

## 1. Domain model

A **base** is a special kind of wiki page. Rather than a separate top-level
entity, the existing `pages` table is extended with an `is_base` boolean flag
and a `base_schema_version` integer counter. When a page is a base, its
structured data lives in three companion tables keyed by `page_id`. A base can
be created fresh or an ordinary page can be converted into one (optionally from
a starter template such as kanban).

Hierarchy of concepts:

- **Base** = a page flagged `is_base`. Owns a name, description, icon, lives in
  a space, belongs to a workspace, has a creator. Carries a schema-version
  counter that is bumped on structural changes (used for cache invalidation and
  to signal completion of background jobs).
- **Property** (a.k.a. field/column) — the schema. A base has an ordered set of
  typed properties. One property is the **primary** property (the row's title
  column). Stored in `base_properties`.
- **Row** (record) — one data record. Cell values are stored as a single JSONB
  object keyed by property id. Stored in `base_rows`.
- **View** — a saved presentation (table or kanban) with its own filter/sort/
  grouping/visibility/ordering configuration. Stored in `base_views`.

### DB tables (from the bases migration)

**`pages`** (extended): adds `is_base` (bool, default false) and
`base_schema_version` (int, default 0). A partial index lists base pages per
space by position, excluding soft-deleted rows.

**`base_properties`** — composite PK `(page_id, id)`; `id` is a short varchar
(client-generated, not a UUID). Columns: `name`, `type` (varchar), `position`
(fractional-index varchar for ordering), `type_options` (jsonb), `is_primary`
(bool), `schema_version` (int), workspace/timestamps, `deleted_at` (soft
delete). Type-conversion staging columns: `pending_type`,
`pending_type_options`, `pending_token` — set while a background job rewrites
cells to a new type; the live `type` stays on the old kind until the job
commits so cells keep rendering. A unique index on `(page_id, lower(trim(name)))`
over live rows enforces case/whitespace-insensitive unique property names
(formulas reference properties by name, so names must be unique).

**`base_rows`** — UUID PK (v7, time-ordered). Columns: `page_id`, `cells`
(jsonb, default `{}`), `position` (fractional-index varchar), `creator_id`,
`last_updated_by_id`, workspace/timestamps, `deleted_at`. Indexed by
`(page_id, position)` for ordered listing and by `(page_id, updated_at)` /
`(page_id, created_at)` for sort-by-system-field.

**`base_views`** — UUID PK. Columns: `page_id`, `name`, `type` (varchar,
default `table`), `position`, `config` (jsonb, default `{}`), workspace,
`creator_id`, timestamps.

### Server-side SQL helpers (defined in the migration)

The migration installs immutable Postgres functions used by the
filter/sort engine to extract typed values out of the `cells` JSONB:
`base_cell_text`, `base_cell_numeric` (regex-guarded numeric cast),
`base_cell_timestamptz` (plpgsql with exception handler returning NULL on bad
dates), `base_cell_bool` (accepts true/t/yes/1/… string forms), and
`base_cell_array`. Plus `jsonb_set_many(target, patches)` which applies a batch
of cell patches to a row where a JSON `null` patch **deletes** the key rather
than storing null. A reimplementation must replicate these coercion/patch
semantics (they define what filters match and how cell writes behave).

---

## 2. Property (field/column) types

Seventeen types. Each has a client descriptor declaring: cell renderer, icon,
label, allowed filter operators, filter-input widget kind
(`choices|number|boolean|text|person|date`), whether it is a **system** type
(read-only, computed), whether it exposes configurable options, an optional
system accessor (derives value from the row rather than from `cells`), and an
optional default-type-options factory.

| Type | System | Options | Config (type_options) |
|---|---|---|---|
| `text` | no | yes | `richText?`, `defaultValue?` |
| `longText` | no | yes | (multi-line text) |
| `number` | no | yes | `format` (plain/currency/percent/progress), `separators` style, `precision`, `currencyCode`, `currencySymbol`, `defaultValue?` |
| `select` | no | yes | `choices[]` (id,name,color,optional category), `choiceOrder[]`, `disableColors?`, `defaultValue?` |
| `status` | no | yes | same shape as select; choices carry a `category` of todo/inProgress/complete; seeded with default status choices |
| `multiSelect` | no | yes | select-style choices; value is an array |
| `date` | no | yes | `dateFormat`, `timeFormat` (12h/24h), `includeTime?`, `defaultValue?` |
| `person` | no | yes | `allowMultiple?`, `defaultValue?`; references workspace users |
| `file` | no | no | attachment(s) |
| `page` | no | no | reference to a wiki page |
| `checkbox` | no | yes | `defaultValue?` (bool) |
| `url` | no | yes | `defaultValue?` |
| `email` | no | yes | `defaultValue?` |
| `formula` | **yes** | no | computed; type_options hold compiled formula (see §4) |
| `createdAt` | **yes** | no | accessor: row.createdAt |
| `lastEditedAt` | **yes** | no | accessor: row.updatedAt |
| `lastEditedBy` | **yes** | no | accessor: row.lastUpdatedById ?? creatorId |

Notes:
- Choice-based types (select/status/multiSelect) reference a set of colored
  choices with a stable id/order; deleting a choice, reordering, and default
  values are all configurable.
- **Type conversion** is a first-class flow: changing a property's type may
  spawn a background job that rewrites every row's cell for that property. The
  property carries pending type/options and a token during the job; the client
  shows a "converting" state and listens for a schema-bump event to know it
  finished. `updateProperty` returns a `jobId` when such a job was started.
- `person`, `page`, and `lastEditedBy` cells store ids; the row-list response
  ships a `references` side-table resolving user ids -> {name, avatarUrl} and
  page ids -> resolved page info, so the client need not N+1 fetch.

---

## 3. View types & per-view capabilities

`type` union declared: `table`, `kanban`, `calendar`. **Only `table` and
`kanban` are implemented**; `calendar` exists in the type union but has no
renderer (falls back to table) and is not offered in the create-view menu —
treat it as a planned/unbuilt type.

**View config** (JSONB `config`) fields:
- `sorts[]` — ordered list of `{ propertyId, direction: asc|desc }`.
- `filter` — a **filter group tree**: a node is either a condition
  `{ propertyId, op, value? }` or a group `{ op: and|or, children: [...] }`,
  nested arbitrarily (AND/OR groups).
- `visiblePropertyIds` / `hiddenPropertyIds` — column visibility.
- `propertyWidths` — per-column pixel widths (table).
- `propertyOrder` — column order override.
- Kanban-only: `groupByPropertyId` (the select/status column to lane by),
  `hiddenChoiceIds` (collapsed/hidden lanes), `choiceOrder` (lane order).

**Filter operators** (full engine set): `eq, neq, gt, gte, lt, lte, contains,
ncontains, startsWith, endsWith, isEmpty, isNotEmpty, before, after, onOrBefore,
onOrAfter, any, none, all, isWithin`. Each property type advertises the subset
it supports (e.g. number: eq/neq/gt/lt/isEmpty/isNotEmpty; date adds
before/after/onOrBefore/onOrAfter/isWithin; multiSelect: any/none/isEmpty/
isNotEmpty).

**Date filter values** support three modes: `exact` (a date), `relative` (an
anchor: today/tomorrow/yesterday/oneWeekAgo/oneWeekFromNow/oneMonthAgo/
oneMonthFromNow), and `range` (past/this/next × week/month/year). The engine
resolves relative anchors/ranges server-side at query time.

**Table view**: spreadsheet grid with column resize/reorder, row reorder
(drag), keyboard cell navigation, row selection + bulk delete, inline cell
editing, a row-number gutter, add-row affordance, virtualized/paginated
scrolling, and a row-detail modal (expand a row into a form of per-field
editors). CSV export of the whole base is available.

**Kanban view**: cards grouped into columns by a select/status property. A
synthetic "no value" column collects ungrouped rows. Supports card drag between
columns (which writes the group property on drop), column drag to reorder,
per-column collapse/hide, per-column card counts, add-card per column, and a
configurable set of card face fields. Group-by picker selects the lane
property.

**Local-first view drafts**: each user gets a per-(user,base,view) draft of
filter+sorts persisted in browser localStorage, layered over the saved view
baseline, with a banner offering to save or discard — so filtering/sorting can
be explored without mutating the shared view.

---

## 4. Formula engine (`base-formula` package)

A self-contained TypeScript package with split client/server entry points. The
**client** surface exposes parse, resolve, typecheck, cycle-detect, format
(pretty-print), and the function registry (for the picker) — everything needed
to author and validate a formula **without evaluating** it. The **server**
surface adds the evaluator and executes formulas.

**Pipeline:** tokenizer -> `parseRaw` (recursive-descent, produces a *raw* AST
where property references are still by name) -> `resolve` (maps property names
to ids, producing the resolved AST + dependency list) -> `typecheck` (infers a
result type from a property-type map) -> stored as compiled `FormulaTypeOptions`
`{ source, ast, resultType, dependencies[], astVersion: 1, formatOptions? }` ->
server `evaluate(ast, row, ctx)` at recompute time.

**AST node kinds:** numeric/string/boolean/null literals, property reference
(`prop` by id; raw form is `propName`), n-ary operator node, `if`/`and`/`or`
short-circuit nodes, and function `call`. **Operators:** arithmetic
`+ - * / %`, comparison `== != > < >= <=`, unary negate and logical not.

**Value model:** a cell value is `number | string | boolean | null |
ErrorCell`. Dates are represented as ISO-8601 UTC strings (same as the date
property stores). Errors are in-band, distinguishable objects
`{ __err: code, msg, v:1 }` with codes `MISSING_PROP, TYPE_MISMATCH,
DIV_BY_ZERO, DATE_INVALID, DEPTH_EXCEEDED, DEPENDENCY_ERROR`; an error
propagates through dependent formulas rather than throwing.

**Result/param types:** `number | string | boolean | date | null`. Functions
declare arity (min/max, max null = variadic), param types (`any` /
`variadic-any` / a fixed list), a return type (fixed or a function of arg
types), a category, and doc text.

**Function catalog** (registry, case-insensitive lookup, keyed lowercase):
- **math:** round, floor, ceil, abs, min, max, mod, add, subtract, multiply,
  divide, pow, sqrt, sum, mean, average, median.
- **string:** concat, length, contains, lower, upper, trim.
- **date:** now, today, dateAdd, dateBetween.
- **logic:** empty. (Plus `if`/`and`/`or` handled as AST nodes, not registry
  functions.)
- **coercion:** toNumber, toString.

**Dependency graph** (`BaseFormulaGraph`): built from each formula property's
declared `dependencies`. Provides direct deps, reverse deps (dependents), the
set of formulas affected by a set of changed properties, a topological
evaluation order (`evalOrder`) for recompute, and cycle detection when adding a
new formula property (rejects circular references).

**DoS guards:** max formula source length 10,000 chars (checked before
tokenizing), max parse nesting depth 256 (catchable parse error), max eval depth
512 / default recursion depth 64 (degrades to error cell). The server evaluator
memoizes per-property results within a single row evaluation.

**Decimal handling:** a dedicated `number` module underlies arithmetic
(precision-aware; separate from JS float defaults) — reimplementation should
preserve deterministic rounding/precision semantics.

Recompute is asynchronous and pushed to clients via WS events
`base:formula:recompute:started` / `:completed`.

---

## 5. HTTP API surface

All endpoints are POST to `/bases/...` (JSON body; this codebase uses POST for
reads too). Reconstructed from the client service layer.

**Base:**
- `POST /bases` — list bases in a space `{ spaceId, cursor?, limit? }` -> paginated `IBase[]`.
- `POST /bases/create` `{ name, description?, icon?, pageId?, spaceId }` -> `IBase`.
- `POST /bases/info` `{ pageId }` -> `IBase` (name, icon, properties[], views[], permissions, schemaVersion).
- `POST /bases/update` `{ pageId, name?, description?, icon? }` -> `IBase`.
- `POST /bases/delete` `{ pageId }`.
- `POST /bases/convert` `{ pageId, template? ('kanban') }` -> `IBase` (turn a page into a base).
- `POST /bases/export-csv` `{ pageId }` -> CSV blob (content-disposition filename).

**Properties:**
- `POST /bases/properties/create` `{ pageId, name, type, typeOptions?, requestId? }` -> `IBaseProperty`.
- `POST /bases/properties/update` `{ propertyId, pageId, name?, type?, typeOptions?, requestId? }` -> `{ property, jobId|null }` (jobId set when a type-conversion job started).
- `POST /bases/properties/delete` `{ propertyId, pageId, requestId? }`.
- `POST /bases/properties/reorder` `{ propertyId, pageId, position, requestId? }`.

**Rows:**
- `POST /bases/rows` `{ pageId, cursor?, limit?, filter?, sorts? }` -> paginated `IBaseRow[]` **plus** a `references` side-table (users, pages). This is the main data-fetch: filter + sort are applied server-side.
- `POST /bases/rows/create` `{ pageId, cells?, afterRowId?, position?, requestId? }` -> `IBaseRow`.
- `POST /bases/rows/info` `{ rowId, pageId }` -> `IBaseRow`.
- `POST /bases/rows/update` `{ rowId, pageId, cells, position?, requestId? }` -> `IBaseRow` (cells is a patch; null value deletes the key).
- `POST /bases/rows/delete` `{ rowId, pageId, requestId? }`.
- `POST /bases/rows/delete-many` `{ pageId, rowIds[], requestId? }`.
- `POST /bases/rows/reorder` `{ rowId, pageId, position, requestId? }`.

**Views:**
- `POST /bases/views` `{ pageId }` -> `IBaseView[]`.
- `POST /bases/views/create` `{ pageId, name, type?, config? }` -> `IBaseView`.
- `POST /bases/views/update` `{ viewId, pageId, name?, type?, config? (patch), position? }` -> `IBaseView`.
- `POST /bases/views/delete` `{ viewId, pageId }`.

Cross-cutting: mutations carry an optional client `requestId` (idempotency /
echo-suppression for the mutating client's own realtime events). Ordering uses
fractional-index string `position` values throughout (properties, rows, views).
Row listing is cursor-paginated. Permissions ride on `IBase.permissions`
(`canEdit`, `hasRestriction`).

**Realtime (WebSocket, socket.io):** clients `base:subscribe` / `base:unsubscribe`
to a base room and receive granular events: `base:property:{created,updated,
deleted,reordered}`, `base:row:{created,updated,deleted,reordered}`,
`base:rows:{updated,deleted}`, `base:view:{created,updated,deleted}`,
`base:schema:bumped`, `base:formula:recompute:{started,completed}`. The server
gateway delegates base events to an enterprise realtime service via a bridge
that no-ops when the EE module isn't bundled.

---

## 6. Client integration points

- **Route:** `/base/:pageId` renders the base page (keyed by the base's page
  id, not a slug). In this build the route is gated behind a
  feature-unavailable placeholder (EE-only), but the target is the base page
  component.
- **Bases are pages:** because a base *is* a page (flagged `is_base`), it plugs
  into the existing space/page tree, favorites, and permissions. Space listing
  can enumerate base pages; a page can be converted to a base in place.
- **Embedding:** the base view has an embedded mode (title + toolbar variants,
  `base-embed-title`) so a base can be rendered inside another page context.
- **State:** client uses jotai atoms for base state, view drafts, formula
  recompute, and a reference store; TanStack Query for the base info / rows /
  views / property queries; TanStack Table for the grid; socket hook for
  realtime sync.
- **Data resolution:** a base-page resolver query loads base info + first
  view + first page of rows; a page-expand loader resolves `page`-typed cells
  to page previews; a person-search hook backs person-cell/filter pickers.

---

## 7. Effort / decomposition into parallel work units

The feature is large (~139 client files + a formula package + server module +
realtime). Suggested split into independently ownable units with clear
contracts:

**A. Data model + core API + engine (foundation, gates most others)**
DB schema (3 tables + page flags + SQL cell/patch helpers), base/property/row/
view CRUD endpoints, the server-side filter/sort/pagination engine (the
JSONB-cell query builder), fractional-index ordering, permissions. *Contract
first:* freeze `IBase/IBaseProperty/IBaseRow/IBaseView`, the filter tree schema,
and the operator set so downstream work can proceed against fixtures.

**B. Formula engine** (`base-formula` package) — standalone, no UI/DB deps.
Tokenizer -> parser -> resolver -> typecheck -> evaluator -> dependency graph +
function registry. Testable in isolation via fixtures. Sub-split by function
category if needed. Depends on A only for the property-type -> result-type map.

**C. Formula recompute integration** — background job that recomputes affected
formula cells on row/property change using the graph's eval order, plus the
schema-version bumping and WS recompute events. Depends on A + B.

**D. Table/grid view** — TanStack Table grid, cell nav, column resize/reorder,
row reorder/selection/bulk-delete, add-row, virtualization, row-detail modal.
Depends on A (rows API) + F (cell renderers).

**E. Kanban view** — grouping by choice property, card/column DnD, lane
collapse/order, card face fields, counts. Depends on A + F.

**F. Field types (parallelizable per type or per cluster)** — for each type: a
cell renderer/editor, a row-detail field editor, config UI, default value,
filter-input widget, and (choice types) the choice editor. Natural clusters:
text/longText/url/email; number; select/status/multiSelect + choices; date;
person; page; file; checkbox; formula cell; system read-only
(createdAt/lastEditedAt/lastEditedBy). Each is a small, independent unit given
the descriptor-registry pattern (types register into a central registry).

**G. Views config & drafts** — filter builder UI (nested AND/OR groups, per-type
inputs, relative-date presets), sort config, column visibility/order, view tabs
+ create/rename/delete, local-first per-view drafts with save/discard banner.
Depends on A + F.

**H. Property type-conversion pipeline** — pending-type staging, background cell
rewrite job, conversion-warning UX, completion signaling. Depends on A + F.

**I. Realtime sync** — WS subscribe/unsubscribe + per-entity event fan-out on
server; client socket hook reconciling events into query caches with requestId
echo-suppression. Depends on A.

**J. Peripheral** — CSV export, page->base conversion + templates, embedded-mode
rendering, base-page route + space-tree integration. Depends on A.

Recommended sequencing: land A's contracts + B first (they unblock everything),
then fan out D/E/F/G in parallel, with C/H/I/J following once the core mutation
paths exist.
