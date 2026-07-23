# Base Synthesis — Design Input for a Clean-Room "Structured Bases" Feature

> **Purpose.** Inform a clean-room reimplementation of a Notion/Airtable-style *structured database* feature ("Bases") for our self-hosted, low-memory wiki: tables with typed fields, multiple views over one record set, per-view filter/sort/group, and a formula engine. This is a **synthesis** brief — for each area we study how the market leaders solve it, then deliberately design **ours** as a distinct combination rather than a clone of any single product.
>
> **Method.** Web research (July 2026). Systems are named where we draw from them. This is a product/UX + architecture brief, not code. The "How ours deliberately differs" line is the design anchor for each area.
>
> **Systems studied.** **Notion** (Databases / Data Sources 2025, Formulas 2.0), **Airtable** (field types, view types, formula language), **Coda** (tables + formula language), and two self-hostable open-source references — **Baserow** (real-Postgres data model) and **NocoDB** (SQL-compiled formulas), with **Grist** as a contrast point (Python formula engine, fine-grained access). See Sources at the end.
>
> **Our constraint that shapes everything.** MBHC is a **low-memory, self-hosted** target. The single most important architectural bias below is: *keep computation and paging in the database, keep as little user data resident in application RAM as possible.* This is why we lean toward NocoDB's SQL-compilation model over Grist's in-process Python engine, and toward Baserow's real-table storage — with a twist (see area 5).

---

## The Five Systems Worth Learning From (2026)

| System | Why it's here (current facts) |
|--------|-------------------------------|
| **Notion** | The 2025 **Databases → Data Sources** overhaul made a database a *container of multiple sources*, each with its own schema and pages (API version `2025-09-03`); views stay scoped to a single source, and cross-source joins still require a relation. **Formulas 2.0** added `let`/`lets` variables, `ifs`, `map`/`filter` over lists/relations, dot-notation, optional `prop()`, and multi-line code with comments. The modern bar for container model + readable formulas. |
| **Airtable** | The gold standard for the **view + field + formula** trio: ~**33 field types**, ~**100 formula functions** (date, array, record, regex, text, logical), and six view types (Grid, Calendar, Kanban, Gallery, Timeline, Gantt) over one shared record set, each with independent filter/sort/group. Single-select fields drive Kanban stacks. |
| **Coda** | The **readability** reference for a formula language: name-based references `[Table].[Column]`, **dot-notation chaining** (`Purchases.Filter(...).Sum()`), rows as first-class objects with column attributes, `thisRow`. Deliberately abandoned spreadsheet `A1:E15` addressing for named tables/columns. |
| **Baserow** (OSS) | Self-hostable **real-Postgres** data model: each user table becomes an actual PostgreSQL table (`database_table_{id}`), dynamic Django model classes cached in Redis; schema-less UX backed by real DDL, so native PG indexing and typing apply. Standard (non-Python) formula language, table/field-level permissions. |
| **NocoDB** (OSS) | Self-hostable, sits **on top of a real SQL database**. Its formula engine **compiles to SQL**: alias substitution → AST → type-annotated validation (circular-ref guard) → dialect-specific SQL generation, with parsed trees cached in column metadata. 100+ functions; virtual columns (Lookup/Rollup/Formula); views Grid/Form/Gallery/Kanban/Calendar/Timeline/Gantt/List/Map. The reference for *pushing computation into the DB* — directly aligned with our low-memory goal. |

**Contrast point — Grist:** Python-syntax formulas in a **sandboxed in-process engine** with Excel-compatible functions and best-in-class **row/cell-level access rules**. Powerful, but the engine holds table data in application memory and recomputes per-row in Python — the opposite of our low-memory bias. We steal its *access-rule ideas*, not its *execution model*.

---

## 1. Data Model — bases → tables → fields → records → views

**(a) How the leaders do it**
- **Notion (2025):** `Database` is now a *container* of one or more **Data Sources**; each Data Source has its own schema (properties) and its own pages (records); **Views** render exactly one source at a time. You cannot show fields from two sources in one view — connecting them still needs a **relation** property. A page's body *is* a record, so every row is also a document.
- **Airtable:** rigid, clean hierarchy — `Workspace → Base → Table → Field/Record`; **Views** belong to a table and share its record set. No "page body" — a record is pure structured data (with an expand modal).
- **Baserow / NocoDB:** `Workspace/Project → Database → Table → Field → Row`, Views per table. Baserow stores each table as a real PG table; NocoDB maps onto existing SQL tables. Records are rows, not documents.
- **Coda:** blurs doc and table — a Doc contains Pages, Pages contain Tables (canvas objects); tables are referenceable by name across the whole doc.

**(b) Differentiation ideas for our synthesis**
1. **A Base is a wiki object, not a separate app.** Model the hierarchy as `Space → Base → Table → Field → Record → View`, where a **Base is a first-class page type** living in the normal wiki tree (like any other page). This inherits our existing space permissions, search, and linking for free — no parallel "database product" bolted on. Notion couples page-and-record; Airtable fully separates them; we couple *Base-and-page* but keep *records lightweight* (see #2).
2. **Records are rows with an optional attached page — not every row is a document.** Notion makes every row a full page (heavy); Airtable makes none a page (can't write long-form). Ours: a record is a typed row by default; **any record can "grow a page"** on demand (a linked wiki page becomes its rich body). Cheap by default, expandable when needed — better for our low-memory target than Notion's row-is-always-a-page.
3. **Multi-source container, but with an explicit "linked view" join layer.** Adopt Notion's container-of-sources idea (Tasks + Projects + Contacts under one Base) so related tables live together — but add a first-class **Linked View** that can *display* joined columns from a related table read-only (via relation), softening Notion's hard "one source per view" wall without pretending separate tables are one table.
4. **Schema is data, versioned with the page.** Store field/view definitions as versioned metadata attached to the Base page, so schema changes ride our existing page-history/audit rails (rename a field → audit event; revert → schema revert). Neither Airtable nor Baserow versions schema against a wiki history model.

**(c) How ours deliberately differs:** *A Base is a native, version-tracked wiki page containing typed tables whose records are lightweight rows that can optionally "grow" a full wiki page — combining Notion's container-of-sources with Airtable's clean row/field rigor, without making every row a heavyweight document.*

---

## 2. Field Types — which to support; how select/relation/formula configs work

**(a) How the leaders do it**
- **Airtable:** ~33 types grouped as text / number / date-time / choice (single & multi select) / relational (Link to record, Lookup, Rollup, Count) / computed (Formula, created/modified time & by) / special (Attachment, Button, Barcode, Rating). Select options carry stable IDs + colors; Link fields point at another table and can be one- or two-way; Lookup/Rollup ride *on top of* a Link.
- **Notion:** ~= same core set as *properties*; relation is two-way by default (each side auto-gets a synced property); Rollup aggregates across a relation; formula is a property type.
- **Baserow / NocoDB:** real-DB-backed types (text, long text, number, boolean, date, single/multi select, link-to-table, lookup, rollup/count, formula, file). NocoDB's Lookup/Rollup/Formula are *virtual columns* computed in SQL; Baserow's are real columns or computed.
- **Grist:** column types are lighter (Text, Numeric, Int, Bool, Date, Choice, Reference, ReferenceList, Any) and *any* column can carry a formula — type is almost orthogonal to formula-ness.

**(b) Differentiation ideas for our synthesis**
1. **A tight, opinionated core set — not 33.** Ship ~14 well-built types: Text, Long text, Number, Checkbox, Date/DateTime, Single-select, Multi-select, Relation, Lookup, Rollup, Formula, Attachment, User (member picker), and Created/Updated (by/at). Airtable's long tail (Barcode, Button, Phone/Email/URL as distinct types) is mostly Text-with-validation — we model those as **one Text type with a `format` validator**, cutting type sprawl while keeping the UX affordances.
2. **Select options are first-class rows in a hidden option table, with stable IDs.** Both Airtable and Notion store select options as embedded metadata; renaming/recoloring is fine but *merging* and *reordering at scale* is clumsy. We store options with immutable IDs + label + color + order, so renames never break formulas/filters and Kanban stacks stay stable. Multi-select = ordered set of those IDs.
3. **Relations are explicit foreign keys with a declared cardinality.** A Relation field names the target table and its cardinality (one↔one, one↔many, many↔many) and whether it's symmetric (auto-creates the reverse field, Notion-style) or one-way. Many↔many is backed by a junction table (real DB), so our low-memory engine can index and join it in-DB rather than in app RAM. **Lookup** and **Rollup** are thin declarations *over* a Relation (target field + aggregation), exactly like Airtable — never standalone.
4. **Formula field config is decoupled from result type.** Borrow Grist's insight: author writes an expression; the engine **infers** the result type (number/text/date/boolean/list) and the column adopts it. But — unlike Grist — the formula is *compiled to SQL* (see area 4), so a formula column can be **native-indexed and filtered in-DB**. This is a genuine merge Airtable (typed but opaque) and Grist (inferred but in-memory) don't offer together.

**(c) How ours deliberately differs:** *A deliberately small core of ~14 types where "Text + validator" absorbs Airtable's long tail, select options are stable-ID rows (rename-safe), relations are explicit typed foreign keys with Lookup/Rollup layered on top, and formula columns infer their result type yet stay SQL-compiled and index-able.*

---

## 3. View Types + filter / sort / group UX

**(a) How the leaders do it**
- **Airtable:** six views over one record set — **Grid, Calendar, Kanban, Gallery, Timeline, Gantt** — each with its own saved filter set, multi-level sort, and grouping; Kanban stacks by a single-select (or link) field; Gallery/Kanban use an attachment as the card cover. Views are per-table and independently configured.
- **NocoDB:** the widest set — **Grid, Form, Gallery, Kanban, Calendar, Timeline, Gantt, List, Map**; each view keeps its own filters/sorts/hidden-fields, isolated from others.
- **Notion:** Table, Board (Kanban), Timeline, Calendar, List, Gallery; filters/sorts per view, grouping + sub-grouping on Board; each view targets one data source.
- **Baserow:** Grid, Gallery, Kanban, Calendar, Form; per-view filters (with filter *groups* / AND-OR trees), sorts, field visibility.

**(b) Differentiation ideas for our synthesis**
1. **Ship the 80/20 set first, add on demand:** **Grid, Kanban, Gallery, Calendar, Form** — the five that cover the vast majority of real use. Defer Timeline/Gantt/Map (heavy, niche) to a plugin tier. This keeps the initial engine small (a low-memory win) while matching Baserow's practical set.
2. **Filters are a real boolean tree compiled to a SQL `WHERE`, not a flat AND list.** Adopt Baserow's AND/OR filter *groups* but go further: the filter tree compiles directly to a parameterized SQL predicate (leveraging our real-table storage), so a 500k-row table filters at DB speed with near-zero app memory. Airtable/Notion evaluate a flat-ish filter set; we expose nested groups *and* run them in-DB.
3. **Views are cheap, named, and shareable per-space.** A view is just a saved `{filter tree, sort list, group key, hidden fields, view-type config}` blob attached to the table — creating one is free and instant. Add a **"personal view" vs "shared view"** distinction (a personal view is visible only to its creator, like a private filter), which Airtable gates behind paid tiers and we make native — tying into our existing personal-space philosophy.
4. **Grouping is a first-class DB `GROUP BY`, and Kanban is just "group-by-select rendered as columns."** Model Kanban, grouped-Grid, and Gallery-sections as *one grouping primitive* with different renderers, rather than three separate code paths. One well-indexed grouping engine → less code, less memory, consistent behavior. The card cover / stack field are just render hints on the shared grouping config.

**(c) How ours deliberately differs:** *Five core views launched, backed by a single grouping primitive (Kanban = group-by-select rendered as columns) and a nested AND/OR filter tree that compiles to an in-database SQL `WHERE`/`GROUP BY` — so large tables filter and group at DB speed with negligible app RAM, plus native personal-vs-shared views.*

---

## 4. Formula Engine — function set, syntax, type system, references

**(a) How the leaders do it**
- **Notion Formulas 2.0:** readable functional language — `let`/`lets` locals, `ifs` (flat multi-branch), `map`/`filter` over lists and relations, **dot-notation** (`prop("Tags").filter(...)`), optional `prop()`, multi-line with comments, four built-in properties. Types: string, number, boolean, date, list, person. Formulas reference *properties* of the current row and can traverse relations.
- **Airtable:** ~100 functions across date/time, array, record, regex, text, logical, numeric; references are bare field names `{Field Name}`; operators `+ - * / &`; no user variables (until recently) — expressions get deeply nested. Returns one typed value per cell.
- **Coda:** the most *readable* — named `[Table].[Column]` references, **dot-notation chaining** as the core idiom (`Tasks.Filter(Status="Done").Count()`), `thisRow`, rows are objects; the language reads left-to-right as a pipeline.
- **NocoDB:** ~100 functions, but the engine **compiles the formula AST to dialect-specific SQL** (Postgres `INTERVAL` for date math, etc.), with circular-reference detection at validate time and cached parse trees — computation happens *in the database*.
- **Grist:** full **Python** in a sandbox + Excel-compatible helpers; `$ColName` and `rec.ColName` references, `$group` for summaries; maximally powerful but executes **in application memory, per row**.

**(b) Differentiation ideas for our synthesis**
1. **Coda-readable syntax, NocoDB execution model.** Author in a clean, named, **dot-notation pipeline** language (`Tasks.filter(Status = "Done").count()`, `thisRow.Owner.Email`) — the readability we like from Coda + Notion 2.0 — but **compile it to parameterized SQL** like NocoDB, so it runs in-DB and stays low-memory. This exact pairing (best syntax + SQL execution) is the headline bet of the formula engine.
2. **Static type inference with a circular-ref guard, computed at save.** Parse → AST → infer result type (number/text/date/bool/list/record) → reject cycles and type errors *before* the column is saved (NocoDB does the cycle check; we add stronger inference). No runtime type surprises; the column's type is known and index-able.
3. **First-class variables and flat conditionals from day one.** Ship `let`/`lets` and `ifs` (Notion 2.0) as core syntax, not an afterthought — deeply nested `IF()` (Airtable's pain point) is banned by having `ifs` and locals available immediately.
4. **A two-tier function set: "safe/SQL-pushable" vs "app-side."** Most functions (math, text, date, logical, aggregation over relations) compile to SQL and run in-DB. A small, clearly-marked set that *can't* be expressed in SQL falls back to a bounded app-side evaluator over a single row's already-loaded values (never the whole table). This keeps the common path memory-free while still allowing the odd exotic function — a middle path between NocoDB (SQL-only) and Grist (all-in-memory).

**(c) How ours deliberately differs:** *Coda/Notion-2.0-style readable dot-notation syntax with `let`/`ifs`/`map`/`filter`, statically type-inferred and cycle-checked at save, then **compiled to parameterized SQL** so formulas evaluate in the database — with a small, explicitly-marked app-side fallback for the few functions SQL can't express, never loading the whole table into RAM.*

---

## 5. Performance / Scale for Self-Hosted — tie to our low-memory goal

**(a) How the leaders do it**
- **Baserow:** stores each user table as a **real PostgreSQL table** (`database_table_{id}`) with dynamically generated Django models cached in Redis. Upside: native PG **indexing, typing, and joins**; filters/sorts push down to SQL. Downside: **DDL churn** on every schema edit and a proliferation of tables (autovacuum, planner-stats, catalog bloat cost at very high table counts).
- **NocoDB:** rides an **existing SQL database** and compiles formulas/filters/rollups to SQL — computation lives in the DB, the Node app stays thin. Excellent memory profile; bounded by DB tuning.
- **Grist:** loads the document's data into a **sandboxed Python engine in application memory** and recomputes formulas per-row in-process. Great power and cell-level rules, but **memory scales with data** — wrong shape for our target.
- **Pagination reality (general):** naive `LIMIT/OFFSET` degrades badly on large tables (the DB still walks all skipped rows); **keyset / cursor pagination** (`WHERE (sort_key, id) > (:last_key, :last_id) ORDER BY … LIMIT n`) stays O(page) at any depth.

**(b) Differentiation ideas for our synthesis (all tuned to low-memory MBHC)**
1. **Real columns in shared tables with a tenant/table key — not one PG table per user table.** Baserow's real-table storage gives us SQL push-down, which we want, but its *one-table-per-user-table* explosion is a poor fit for a many-small-bases wiki (catalog/autovacuum overhead, DDL on every field add). Our synthesis: store records in a **modest number of physical tables partitioned by base/table id**, with typed columns provisioned per field (adding/altering columns via controlled, batched DDL) — capturing SQL-native indexing *without* thousands of tables. This is the deliberate divergence from Baserow.
2. **Keyset pagination everywhere; `LIMIT/OFFSET` is banned in the view path.** Every Grid/Gallery/Kanban fetch is cursor-based on `(sort_key, record_id)`. Constant memory and constant latency at row 10 or row 500k — directly serving the low-memory goal and avoiding the `OFFSET` trap the leaders' UIs can hit on deep scroll.
3. **Push filter/sort/group/formula into SQL; stream, never materialize.** Because filters compile to `WHERE`, grouping to `GROUP BY`, and formulas to SQL expressions (areas 3 & 4), a view render is *one indexed query returning one page* — the app never holds the table in RAM. This is the anti-Grist stance and the core reason our engine can run on a small box.
4. **Automatic indexing driven by view configuration.** When a view sorts/filters/groups on a field, lazily ensure a matching index exists (composite on the sort+id keyset, single on hot filter fields), created in the background and reused across views. Users get fast large tables without touching SQL — an operational nicety none of the leaders expose to self-hosters.
5. **Bounded formula recompute.** On an edit, recompute only the dependent formula cells of affected rows (dependency graph from the type-inference pass), as targeted SQL `UPDATE`s — never a full-table Python sweep. Keeps write amplification and memory bounded on big tables.

**(c) How ours deliberately differs:** *Real typed SQL columns for index/join push-down like Baserow, but partitioned into a modest set of physical tables (not one-per-user-table) to avoid catalog/autovacuum blow-up; mandatory keyset pagination; and every filter/sort/group/formula compiled to a single streamed SQL query — so a self-hosted box renders a 500k-row view in near-constant memory, the explicit opposite of Grist's load-it-all-in-RAM engine.*

---

## Cross-Cutting Design Bets (summary table)

| Area | Leader we lean on | The deliberate MBHC twist |
|------|-------------------|---------------------------|
| Data model | Notion (container-of-sources) | Base = native versioned wiki page; rows are light, can "grow" a page |
| Field types | Airtable (rigor) + Grist (type inference) | ~14 core types; Text+validator absorbs the long tail; stable-ID select options |
| Views | Baserow/NocoDB (practical set) | 5 core views on one grouping primitive; nested filter tree → SQL |
| Formula | Coda/Notion 2.0 (syntax) + NocoDB (SQL compile) | Readable dot-notation, type-inferred, **compiled to SQL**, tiny app-side fallback |
| Performance | Baserow (real columns) + NocoDB (in-DB compute) | Partitioned physical tables (not per-user-table); keyset paging; auto-indexing |

---

## Sources

- Notion — [Data sources & linked databases (Help)](https://www.notion.com/help/data-sources-and-linked-databases), [Data source (API reference)](https://developers.notion.com/reference/data-source), [Notion Data Sources Explained 2025 (NotionApps)](https://www.notionapps.com/blog/notion-data-sources-update-2025), [Multiple Data Sources (Thomas Frank)](https://thomasjfrank.com/notion-databases-can-now-have-multiple-data-sources/)
- Notion Formulas 2.0 — [What's changed (Help)](https://www.notion.com/help/guides/new-formulas-whats-changed), [Formula 2.0 Deep Dive (21notion)](https://21notion.com/en/blog/notion-formula-2-deep-dive), [Cheat Sheet (Thomas Frank)](https://thomasjfrank.com/notion-formula-cheat-sheet/)
- Airtable — [Formula field reference (Support)](https://support.airtable.com/docs/formula-field-reference), [Field types guide (33 types)](https://shortcuts.sequentialroutine.com/blog/airtable-field-types-guide-lookup-formula-33-types), [Airtable glossary (Softr)](https://www.softr.io/blog/airtable-glossary)
- Coda — [Designing the Coda formula language](https://coda.io/@coda/designing-the-coda-formula-language/coda-formula-language-4), [Basics of Coda formulas (Help)](https://help.coda.io/formulas/the-basics-of-coda-formulas), [Reference people, pages, tables (Help)](https://help.coda.io/en/articles/1215064-reference-people-pages-tables-and-more)
- Baserow — [Database plugin technical docs](https://baserow.io/docs/technical/database-plugin), [Technical introduction](https://baserow.io/docs/technical/introduction), [Baserow on DeepWiki](https://deepwiki.com/baserow/baserow)
- NocoDB — [Formula system architecture (DeepWiki)](https://deepwiki.com/nocodb/nocodb/5.4-formula-system), [Views (Docs)](https://nocodb.com/docs/product-docs/views), [Kanban view (Docs)](https://nocodb.com/docs/product-docs/views/view-types/kanban), [Formulas (Docs)](https://www.mintlify.com/nocodb/nocodb/features/formulas)
- Grist — [Grist vs Baserow](https://www.getgrist.com/lookup/grist-vs-baserow/), [Grist vs NocoDB](https://www.getgrist.com/lookup/grist-vs-nocodb/), [Baserow vs Grist (OpenAlternative)](https://openalternative.co/compare/baserow/vs/grist)
- Pagination / scale — [Fast pagination on PostgreSQL (Chris Done)](https://chrisdone.com/posts/postgresql-pagination/), [Pagination with PostgreSQL (Medium)](https://medium.com/@gdr2409/pagination-with-postgresql-18e0b89e0b1c)
