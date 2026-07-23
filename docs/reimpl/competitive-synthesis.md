# Competitive Synthesis — Design Input for Clean-Room Wiki Features

> **Purpose.** Inform clean-room reimplementations of nine features for a self-hosted, Docmost-style wiki (NestJS backend + React/Mantine frontend). This is a *synthesis* brief: for each feature we study how the market leaders solve it, then deliberately design **ours** to be a distinct combination — not a clone of any single product.
>
> **Method.** Web research (July 2026). Products are named where we draw from them. This document is product/UX-level, not code. "How ours differs" lines are the anchor for each design.
>
> **Scope note.** Docmost's own baseline already includes spaces, groups, page-level view/edit permissions, inline comments with resolve, page history, search, S3 attachments, and a (licensed) REST API. Our job is to *exceed* that baseline with a coherent, differentiated design — clean-room, informed by the leaders below but copying none.

---

## STEP 1 — The Five Systems Worth Learning From (2026)

We picked five products that, between them, define the state of the art across all nine target features. Not all are "pure" wikis — two are best-in-class at a specific target feature (structured databases; verification) that generalist wikis do weakly, and studying them is the point.

| # | System | Why it made the list (current facts) |
|---|--------|--------------------------------------|
| 1 | **Confluence** (Atlassian) | The enterprise reference. Deepest *layered* model: global permissions → space permissions → per-page content **restrictions** (restrictions override space perms). Ships **Verified Pages**, a native **audit log** (3-yr default retention, CSV export up to 100k events), global + space **templates** with form variables, and mature **PDF export** (page + whole-space, customizable stylesheet + layout). Best teacher for permissions, audit, verification, templates, PDF. |
| 2 | **Notion** | The flexibility reference. Private-by-default pages, a dedicated **Private** sidebar section, and **teamspaces** with private visibility — the cleanest personal↔shared model. **Resolve** archives an inline thread with a "Resolved" filter to restore. **Formulas 2.0** (`let`/`lets` variables, `ifs`, dot-notation, multi-line editor) and the 2025 **Bases / Data Sources** overhaul (multiple schemas under one database) are the modern bar for our "base" feature. Database templates auto-fill properties. |
| 3 | **Outline** | The open-source peer closest to our stack and philosophy (self-hosted, modern TS). Its **API** is the model we most want to emulate: personal API keys created in Settings, **scoped to endpoint prefixes** (`documents`, `documents.info`, `collections.info`…), with expiry; empty scope = full user access. Clean RPC design, good read-only-token guidance. Best teacher for API keys/scopes. |
| 4 | **Airtable** | The gold standard for the **"base"** feature — six view types (Grid, Calendar, Kanban, Gallery, Timeline, Gantt) over one shared record set, per-view filter/sort/group, single-select-driven Kanban stacking, and a deep, well-documented **formula field engine**. If we want structured DB views done right, this is the reference, not a generalist wiki. |
| 5 | **Guru** | The gold standard for **verification / trusted content**. Verification = an SME reviews a Card, adds a green check, and it carries a *freshness date* + re-verification interval; verified content is a trust signal that its AI agents prefer when answering. This "trust with an expiry clock" model is more advanced than a static "official" badge and is exactly what feature 7 should aspire to. |

**Secondary references drawn on per-feature:** **BookStack** (role-based per-entity permission *overrides* inheritable down Shelf→Book→Chapter→Page), **GitBook** (change-request / PR-style review-and-merge publishing), **MediaWiki FlaggedRevs** (stable vs. pending revisions, review gating), **Slab** (lightweight verification + unified search). Named inline where used.

---

## STEP 2 — Feature-by-Feature Synthesis

Each feature: **(a)** how 2–3 leaders do it, **(b)** 2–4 differentiation ideas for our synthesis, **(c)** the one-line "how ours deliberately differs."

---

### 1. Personal Space — private per-user spaces

**(a) How the leaders do it**
- **Notion:** every page is *private by default*; a dedicated **Private** section in the sidebar holds pages only you can see; dragging a page into Private revokes everyone else. **Teamspaces** are the shared unit and can be set to Private visibility. Personal and shared live in one tree, distinguished by section.
- **Confluence:** no true "personal space" primitive by default; people fake it with a restricted space or personal-space add-ons. Privacy comes from *space membership* + page restrictions, not a first-class personal container.
- **Outline / BookStack:** organize by Collections / Shelves-Books; "private" is expressed through permissions on those containers rather than a personal-space concept.

**(b) Differentiation ideas for our synthesis**
1. **First-class `personal` space type, one per user, auto-provisioned** at account creation — not a permission trick. It appears in its own sidebar zone ("Yours"), always exists, and can never be deleted (only emptied), so the "where do I put a draft" question has one obvious answer.
2. **Frictionless promote-to-shared.** A page in a personal space gets a single "Move to a shared space" action that *preserves history, comments, and links* and inserts an audit event. Notion's model makes you drag into a section; ours makes graduation an explicit, tracked lifecycle step (draft → published to a team space).
3. **Selective share-out without leaving personal.** Allow read-only "share a single personal page by link/role" *without* moving it, so a personal space can hold both truly-private notes and one-off shares — but a space-level badge always tells you the default is private.
4. **Personal-space quota + "graduation nudge."** Because personal spaces become graveyards, surface a periodic digest ("12 pages untouched 90+ days — archive, delete, or publish?") to keep them from rotting.

**(c) How ours deliberately differs:** *A personal space is a permanent, auto-provisioned first-class container with an explicit, audited "publish to a team space" graduation step — not Notion's sidebar section nor Confluence's permission workaround.*

---

### 2. API Key — programmatic tokens + scopes

**(a) How the leaders do it**
- **Outline:** personal API keys in Settings; **scope = space-separated list of endpoint prefixes** (`documents`, `documents.info`…); optional expiry; empty scope inherits the full user's access. Simple, endpoint-centric.
- **Notion:** internal integration tokens (`secret_…`) with *capability* scopes — **Read / Update / Insert content, Read users** — but access is **resource-gated**: a token sees nothing until a page/database is explicitly connected to the integration. Capability × explicit grant.
- **Confluence/Atlassian:** account-level API tokens that inherit the *user's* full permissions — coarse, no per-token scoping; security relies on the user's own permission set.

**(b) Differentiation ideas for our synthesis**
1. **Two-axis scoping = capability × resource, both required.** Borrow Notion's capabilities (read / create / update / delete, per resource type) *and* Outline's granularity, but make **resource binding explicit**: a token is scoped to specific spaces (or "all my spaces") *and* to verbs. Neither leader does both cleanly.
2. **Tokens can never exceed the granting user's live permissions** — evaluated at request time, not mint time. If the user loses access to a space, every token silently loses it too. (Confluence tokens inherit-at-use but without scoping; we keep inherit-at-use *and* add scoping.)
3. **Service identities, not just personal keys.** Allow workspace-admin-owned "service account" tokens decoupled from any single human, so automations survive offboarding — a gap in all three leaders (Outline/Notion/Atlassian all tie tokens to a person).
4. **Safety rails by default:** show the secret once, store only a hash, mandatory expiry with a max ceiling (e.g. 1 year), last-used timestamp + source IP, one-click revoke, and **every token action lands in the audit log** (feature 6). Default new tokens to **read-only** (echoing Outline's read-only-token guidance) and force an explicit opt-in for write/delete.

**(c) How ours deliberately differs:** *Tokens carry a two-axis scope (capability × space) that can never exceed the owner's live permissions, plus admin-owned service identities that outlive individual users — combining Notion's capability model, Outline's granularity, and a service-account concept neither ships.*

---

### 3. PDF Export — page/space to PDF

**(a) How the leaders do it**
- **Confluence:** export a **single page** (any viewer) or a **whole space / selected page set** (space admin) to PDF; **customizable PDF Stylesheet** (CSS: page size, margins, fonts, page-break behavior) and a **PDF Layout** (title page, headers/footers). Layout customizations apply to space exports, not single-page.
- **GitBook:** clean web-first rendering; PDF/print is a rendered output of the same styled content — consistent typography, less knob-twisting.
- **BookStack / Outline:** straightforward per-page (and book/collection) export to PDF/HTML with minimal styling controls.

**(b) Differentiation ideas for our synthesis**
1. **One export pipeline, three scopes** — page, sub-tree (page + descendants), whole space — driven by the *same* HTML→PDF renderer so output is identical regardless of scope. Avoid Confluence's split where single-page ignores layout.
2. **Theme presets over raw CSS.** Instead of exposing a full editable stylesheet (Confluence power-user trap), ship a few curated **export themes** (e.g. "Compact internal", "Formal report", "Handbook") plus a small structured form (cover page on/off, header/footer tokens, page size). Advanced users get an optional CSS override, but the 90% case is a dropdown.
3. **Structure-aware assembly for multi-page exports:** auto-generated cover, clickable table of contents, preserved heading hierarchy, and **intra-wiki links rewritten to internal PDF anchors** when the target is inside the export set (external links stay hyperlinks). This is where per-page exporters fall down.
4. **Async job + fidelity guarantees.** Large space exports run as a background job with progress + downloadable artifact; the renderer must faithfully carry code blocks, tables, Mermaid/diagrams, callouts, and (optionally) embedded **base** views (feature 9) rendered as static tables. Optional footer stamp: source URL, export timestamp, and (if applicable) verification status (feature 7).

**(c) How ours deliberately differs:** *One renderer serves page/sub-tree/space identically, styling is theme-preset-first (raw CSS only as escape hatch), and multi-page exports are structure-aware — auto-TOC with internal links rewritten to PDF anchors — rather than Confluence's stylesheet-heavy, layout-inconsistent split.*

---

### 4. Resolve Comment — resolve/unresolve inline threads

**(a) How the leaders do it**
- **Notion:** hover a thread → **Resolve** archives the whole conversation, removes it from active view for everyone, and notifies participants; resolved threads move to a **"Resolved" filter** in the comments pane and can be restored. Only "Can edit" or higher may resolve.
- **Confluence:** inline comments anchor to highlighted text; resolving removes the highlight; resolved comments are recoverable from page history/inline-comment management.
- **GitBook:** comments live on change requests and page content; discussion resolves as part of the review-and-merge flow.

**(b) Differentiation ideas for our synthesis**
1. **Resolution requires a reason-or-outcome tag** (optional but nudged): "Fixed", "Won't do", "Answered", "Duplicate". Turns a binary resolve into lightweight decision-logging, so the *why* survives — no leader captures this.
2. **Orphaned-anchor handling as a first-class state.** When the text an inline comment anchored to is edited/deleted, don't silently drop it (a common Confluence pain): move it to an **"Unanchored"** bucket on the thread with the last-known quoted text, so context isn't lost.
3. **Resolved ≠ hidden by default, but quiet.** Keep resolved threads visible as a collapsed margin marker (not fully hidden like Notion) with a workspace/user toggle; one-click **unresolve** reopens and re-notifies. Balance Notion's cleanliness with Confluence's traceability.
4. **Who-can-resolve is configurable**, not hard-wired to "Can edit". Default to *comment author + page editors + thread participants with resolve right*, with a space setting to tighten to editors-only. Every resolve/unresolve is an audit event (feature 6).

**(c) How ours deliberately differs:** *Resolving captures an optional decision tag ("Fixed / Won't do / Answered"), orphaned anchors survive as a visible "Unanchored" state instead of vanishing, and resolved threads stay quietly visible rather than being archived out of sight.*

---

### 5. Template — page templates: create / apply / manage

**(a) How the leaders do it**
- **Confluence:** **global** templates (whole instance) + **space** templates; authored in the normal editor; support **variables** that render an input form when a page is created from the template. Managed via Space → Templates.
- **Notion:** templates are tied to **databases** — "New" from a template auto-creates an entry and can **pre-fill properties** (e.g. Priority = P1, assign a PM). Also standalone page templates and template buttons.
- **GitBook / Outline:** reusable page/document templates, simpler, no variable-form layer.

**(b) Differentiation ideas for our synthesis**
1. **Three template tiers, one authoring surface:** *personal* (in your personal space), *space*, and *workspace/global* — authored in the same editor as any page, promotable up the tiers (personal → space → global) with an approval gate for global. Confluence has global+space; we add personal and a promotion path.
2. **Fill-in placeholders + prefilled metadata, unified.** Combine Confluence's form-variables with Notion's property prefills: a template can declare `{{fields}}` that prompt at creation *and* set default page metadata (tags, owner, verification target, target space).
3. **Live templates with drift signal.** A page can remember the template + version it was created from; when the template updates, show a non-destructive "template changed — review differences" hint. Never auto-mutate the page (that would rewrite user content), just surface drift — nobody in the set does this well.
4. **Template gallery with usage analytics** (uses count, last used, owner) so admins can retire dead templates — templates rot exactly like personal spaces do, and none of the leaders help you garbage-collect them.

**(c) How ours deliberately differs:** *Three promotable tiers (personal→space→global) with a single authoring surface, placeholders and metadata-prefill unified in one mechanism, plus non-destructive template-drift hints and usage analytics for garbage-collection — beyond Confluence's global/space split and Notion's database-bound prefills.*

---

### 6. Audit — audit log of workspace actions

**(a) How the leaders do it**
- **Confluence:** native audit log grouped into **coverage areas / categories**; configurable **retention** (3-yr default new installs, up to 20-yr legacy) capped at 10M records; **CSV export** up to 100k events; **space-level** admins can export their space's slice. Read-only REST audit API.
- **Notion / Outline:** admin/enterprise-tier activity logs of security-relevant events (logins, membership, sharing changes); coarser than Confluence's content-event granularity.
- **BookStack:** an activity/audit view tied to entities and users.

**(b) Differentiation ideas for our synthesis**
1. **Content-events *and* security-events in one stream, filterable by facet** (actor, space, page, event type, time). Confluence separates coverage areas; we present one queryable log with strong facets and permalinks to the affected object.
2. **Every differentiating feature in this doc emits structured events:** token minted/used/revoked (2), permission grant/override (8), verification requested/granted/expired (7), comment resolved with tag (4), template promoted (5), personal→shared graduation (1). The audit log becomes the connective tissue, not an afterthought.
3. **Tamper-evidence for the self-hosted trust story.** Append-only, hash-chained entries (each row references the prior row's hash) so an operator with DB access can't quietly rewrite history undetected — a real differentiator for a *self-hosted* product where the customer *is* the admin.
4. **Scoped visibility + retention policy UI:** space admins see (and export) their space's events; workspace admins see all; retention is a configurable policy with export-before-purge, mirroring Confluence's CSV export but with per-space delegation by default.

**(c) How ours deliberately differs:** *One faceted stream unifying content + security events, fed by every feature in this doc, made tamper-evident via hash-chained append-only rows — a self-hosted integrity guarantee Confluence's editable audit store doesn't offer.*

---

### 7. Page Verification — mark pages reviewed / verified / official

**(a) How the leaders do it**
- **Guru:** an **SME verifies** a Card → green check + **freshness/verification interval**; when the interval lapses it becomes *unverified* and the owner is prompted to re-verify; verified content is a **trust signal** its AI answer-engine prefers. Trust *with an expiry clock.*
- **Confluence:** **Verified Pages** — a content-status check mark; only page owner/admin can apply/remove; automation can flag stale verified pages for re-review.
- **MediaWiki (FlaggedRevs):** **stable vs. pending** revisions — reviewers approve revisions; readers can be shown the last *reviewed* version while edits sit pending; `Special:PendingChanges` queues review. Verification as a *revision gate.*
- **GitBook:** correctness enforced upstream via **change-request review + approval before merge/publish.**

**(b) Differentiation ideas for our synthesis**
1. **Verification pinned to a revision, with a freshness clock.** Merge Guru's expiry + MediaWiki's revision-awareness: "verified" attaches to a *specific page version*; any subsequent edit flips a visible **"verified, then edited — N changes since"** banner (FlaggedRevs-style) instead of silently keeping a stale check. Confluence's badge doesn't track edits-since; we do.
2. **Roles: requester → reviewer → verifier, configurable per space.** A lightweight review request (choose reviewers, like GitBook) that ends in a verify action by an authorized SME. Not a heavy multi-stage approval engine — a single, auditable gate with an owner.
3. **Re-verification intervals + a "Trust" dashboard.** Per-page or per-space cadence (e.g. 90/180 days); a space dashboard lists verified-and-fresh / verified-but-stale / edited-since-verify / never-verified, so gardening is visible. This is Guru's freshness clock generalized to a wiki.
4. **Verification as a first-class signal consumed elsewhere:** boost verified-fresh pages in search ranking, stamp verification state into PDF exports (feature 3), and emit verify/expire events to audit (feature 6). Verification isn't a cosmetic badge; it's a signal the rest of the product reads.

**(c) How ours deliberately differs:** *Verification is bound to a specific revision with a freshness clock — it visibly downgrades to "edited since verified" on the next change and expires on a cadence — combining Guru's expiry, MediaWiki's revision-gating, and a Trust dashboard, unlike Confluence's static, edit-blind check mark.*

---

### 8. Page Permission — granular per-page access control

**(a) How the leaders do it**
- **Confluence:** three layers — **global → space → page restrictions**; page restrictions (view and/or edit) **override** space permissions, including hiding content from users who can see the space. Applying restrictions is itself a gated space permission.
- **BookStack:** **role-based** permissions with **per-entity overrides** inheritable down Shelf → Book → Chapter → Page; multiple roles *stack* (union of abilities); override at any level for targeted control.
- **Notion:** per-page share settings (Full / Edit / Comment / View / None) to people & groups, inherited by sub-pages unless changed.

**(b) Differentiation ideas for our synthesis**
1. **Explicit inheritance model with a visible "effective permissions" resolver.** Combine Confluence's override-power with BookStack's inheritance, but make the *computation legible*: for any page, show "you see this because: space role X + page override Y", and let admins simulate "what can user Z do here?" — the #1 support pain in every layered system.
2. **Additive grants + explicit denies, deterministic precedence.** BookStack stacks roles (pure union — you can't easily *remove* an ability lower down); Confluence restrictions can subtract. We define one clear rule: page-level **deny** always wins over inherited allow; page-level **allow** can widen but never silently override a deny — documented, predictable, testable.
3. **Permission levels tuned for a wiki, incl. `comment-only` and `verify`.** Beyond view/edit, first-class **Comment-only** (read + discuss, no edit — the review use case) and a **Verify** capability (feature 7) so "can approve" is a grantable per-space right, not conflated with admin.
4. **Break-glass + expiring grants, all audited.** Time-boxed access grants ("give contractor edit on this sub-tree for 14 days, auto-revoke") and inheritance that's opt-out per branch — every grant/override/expiry written to audit (feature 6). None of the three leaders offers built-in expiring per-page grants.

**(c) How ours deliberately differs:** *A legible inheritance model with a live "effective permissions" resolver and deterministic deny-wins precedence, plus wiki-tuned levels (comment-only, verify) and time-boxed auto-expiring grants — clearer than Confluence's opaque override stack and more expressive than BookStack's pure role-union.*

---

### 9. Base — structured database views (table/grid/kanban) with fields, filters, and a formula engine

**(a) How the leaders do it**
- **Airtable:** one record set, **six view types** (Grid, Calendar, Kanban, Gallery, Timeline, Gantt); **per-view** filter/sort/group; Kanban stacks by a single-select field; deep, documented **formula field engine** over typed fields.
- **Notion:** table/board/timeline/calendar/gallery/list + chart/form; **each view has its own filters/sorts/layout**; **2025 Bases / Data Sources** — multiple schemas under one database container; **Formulas 2.0** (`let`/`lets` variables, `ifs`, dot-notation, multi-line editor with type-checking).
- **Coda / Airtable:** formulas can reference other fields, roll up relations, and drive computed columns.

**(b) Differentiation ideas for our synthesis**
1. **Base = a page-embeddable, permission-inheriting table** — not a separate app silo. A base lives *in the wiki tree*, inherits the page's permissions (feature 8), and can be embedded read-only inside prose. Airtable/Notion treat the DB as the center of gravity; ours treats the *document* as center and the base as an in-context block.
2. **A small, safe, typed formula language — deterministic and sandboxed.** Take Notion Formulas 2.0's ergonomics (`let`/`lets`, `ifs`, dot-notation, multi-line, inline type errors) but define a **closed, sandboxed function set** (math, text, date, logical, rollup over relations) with **no side effects and static type-checking before save**. Self-hosted means we own the evaluator: it must be resource-bounded (no unbounded recursion, timeouts) so a formula can't DoS the server.
3. **Views as saved, shareable, permissioned lenses.** Every view (grid/kanban/gallery/…) is a named object with its own filter/sort/group *and its own visibility* — you can share a filtered "My open items" kanban without exposing the full table. Combine Airtable's per-view config with our permission model.
4. **First-class link between base rows and wiki pages.** A row can *be* a page (or link to one), so a base doubles as a structured index over documents (e.g. a "Runbooks" base whose rows open real runbook pages with their verification status from feature 7 shown as a column). Bridges the "database vs. document" divide neither Airtable (DB-first) nor a plain wiki (doc-first) crosses.

**(c) How ours deliberately differs:** *The base is a permission-inheriting, page-embeddable block whose rows can *be* wiki pages, driven by a closed, sandboxed, statically-type-checked formula engine — marrying Airtable's views and Notion Formulas 2.0's ergonomics to the document tree, instead of living in a separate database app.*

---

## Cross-Cutting Synthesis Principles

Five threads make the nine features feel like *one product* rather than nine borrowed ideas:

1. **The audit log (6) is the spine.** Tokens (2), permission changes (8), verification (7), resolves (4), template promotions (5), and personal→shared graduations (1) all emit structured, hash-chained events. Nothing important happens without a trace.
2. **Verification (7) is a signal, not a badge.** It feeds search ranking, PDF stamps (3), and base columns (9), and it degrades on edit. Trust is dynamic and revision-aware.
3. **Permissions (8) inherit everywhere and are always legible.** Bases (9), tokens (2), personal spaces (1), and comment-resolve rights (4) all resolve through the *same* effective-permissions engine — one mental model.
4. **The document tree is the center of gravity.** Bases embed in pages, templates author as pages, personal spaces graduate into shared spaces — we resist the "database app" and "separate admin console" gravity wells that fragment Notion/Airtable/Confluence.
5. **Self-hosted is a feature, not a constraint.** Tamper-evident audit (6), a sandboxed/resource-bounded formula engine (9), inherit-at-use tokens (2), and service identities all lean into the fact that the operator owns the box — turning "you run it yourself" into trust guarantees the SaaS incumbents can't make.

---

### Sources

Confluence: [permissions/restrictions](https://support.atlassian.com/confluence-cloud/docs/what-are-confluence-cloud-permissions-and-restrictions/), [page restrictions](https://confluence.atlassian.com/doc/page-restrictions-139414.html), [auditing](https://confluence.atlassian.com/doc/auditing-in-confluence-829076528.html), [PDF export](https://support.atlassian.com/confluence-cloud/docs/export-content-to-word-pdf-html-and-xml/), [customize PDF exports](https://support.atlassian.com/confluence-cloud/docs/customize-exports-to-pdf/), [templates](https://support.atlassian.com/confluence-cloud/docs/create-a-template/), [Verified Pages](https://community.atlassian.com/forums/Confluence-articles/Verified-Pages-Now-Available-in-Confluence/ba-p/2664827).
Notion: [private/teamspaces](https://www.notion.com/help/intro-to-workspaces), [privacy 2025](https://www.notionapps.com/blog/notion-privacy-2025), [comments & resolve](https://www.notion.com/help/comments-mentions-and-reminders), [database templates](https://www.notion.com/help/database-templates), [database views](https://www.notion.com/help/views-filters-and-sorts), [Bases / Data Sources 2025](https://www.notion.com/releases/2025-07-10), [Formulas 2.0](https://www.notion.com/help/guides/new-formulas-whats-changed), [API capabilities](https://developers.notion.com/guides/get-started/overview).
Outline: [API guide](https://docs.getoutline.com/s/guide/doc/api-1rEIXDfLF6), [developers](https://www.getoutline.com/developers), [API key scopes issue](https://github.com/outline/outline/issues/8186).
Airtable: [views overview](https://www.airtable.com/guides/build/create-custom-views-of-data), [Kanban views](https://support.airtable.com/docs/getting-started-with-airtable-kanban-views), [formula field reference](https://coda.io/@kuovonne/kuovonnes-guide-to-airtable/formula-field-reference-57).
Guru: [verification feature](https://www.getguru.com/features/verification), [how content is verified](https://help.getguru.com/docs/verifying-and-unverifying-cards).
Secondary: BookStack [roles & permissions](https://www.bookstackapp.com/docs/user/roles-and-permissions/); GitBook [change requests](https://gitbook.com/docs/collaboration/change-requests); MediaWiki [FlaggedRevs](https://www.mediawiki.org/wiki/Help:Extension:FlaggedRevs); Docmost [docs](https://docmost.com/docs/) & [API](https://docmost.com/docs/user-guide/api).
