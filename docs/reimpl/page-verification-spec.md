# Page Verification — Behavior Specification

Clean-room, behavior-only spec. Describes WHAT the feature does so it can be reimplemented independently. No implementation code, no upstream file/identifier layout.

## 1. Purpose & User-Facing Behavior

Page Verification lets a wiki page be marked as "kept accurate" by named reviewers, and surfaces that trust state to readers. A page can carry exactly one verification configuration at a time. There are two distinct workflows a page can opt into:

- **Recurring verification** ("expiring" type): assigned verifiers periodically re-confirm the page is still accurate. The page has an expiration that is either a repeating period (e.g. every 30 days), a single fixed calendar date, or indefinite (never expires). Best positioned for runbooks, FAQs, and living documentation.
- **Approval workflow** ("qms" / quality-management type): the page moves through a formal document lifecycle — Draft → In Approval → Approved → Obsolete — with named approvers. Positioned for SOPs and controlled documents (ISO 9001, ISO 13485, FDA-style processes).

A small verification indicator appears in the page header. Readers see the current state (e.g. "Verified", "Review needed", "Verification expired", "Draft", "In Approval", "Approved", "Obsolete"); people with edit rights can open a modal to configure, verify, approve/reject, or remove verification. A separate workspace-settings screen lists all verified/tracked pages across spaces.

The feature is license/plan-gated behind a "page verification" feature flag. When the plan does not include it, the header control is shown in a disabled/locked state with an upgrade hint tooltip, and the page-menu entry is disabled with an upgrade tooltip.

## 2. UI/UX Flow (screens, controls, states)

### 2.1 Header indicator (badge)

Rendered next to the page title. Behavior by condition:

| Condition | Rendering | Interaction |
|---|---|---|
| Feature not licensed, editable context | Neutral shield icon button, tooltip "Add verification — <upgrade hint>" | Click is a no-op |
| Feature not licensed, read-only context | Hidden | — |
| Info still loading | Hidden | — |
| Status = none, editable | Neutral shield icon button, tooltip "Set up verification" | Opens the verification modal |
| Status = none, read-only | Hidden | — |
| Status ≠ none | Filled rosette icon + status label text, color per status; tooltip shows status label, or for a verified page with an expiry, "Verified until <long date>" | Opens the verification modal |

Status label text and color mapping:

| Status | Label | Color family |
|---|---|---|
| verified | "Verified" | blue |
| approved | "Approved" | blue |
| expiring | "Review needed" | orange |
| in_approval | "In Approval" | orange |
| expired | "Verification expired" | red |
| draft | "Draft" | gray |
| obsolete | "Obsolete" | gray |
| none | (no label) | gray |

### 2.2 Page-menu entry

A menu item in the page's action/overflow menu. Label is "Add verification" when the page has no verification (status none / no record), otherwise "Edit verification". Disabled with an upgrade tooltip when the feature is unlicensed; otherwise clicking opens the verification modal.

### 2.3 Verification modal

Single modal whose title/icon reflect state. When status = none it shows the **Setup** flow; otherwise it shows the **Manage** flow. Modal icon is a shield tinted blue for verified/approved, red for expired, neutral otherwise.

#### Setup flow (status = none)

1. **Workflow chooser** (first screen): two selectable cards — "Recurring verification" and "Approval workflow" — each with a short description, a bullet summary, and a "best for" line. Selecting a card advances to the configuration step for that type.
2. **Configure step** (has a "Back" control returning to the chooser):
   - **Verifiers** section: a searchable people-picker to add verifiers, and a list of currently selected verifiers each removable. The current user is pre-added as the first verifier by default. Adding is capped at a maximum of 5 verifiers; the picker is hidden once the cap is reached. Duplicate selection is ignored.
   - **Recurring type only:** an **Expiration** control (see 2.5) and a **Confirm** checkbox labeled "I've reviewed this page for accuracy".
   - **Approval type only:** no expiration and no confirm checkbox in setup.
   - Submit button label: "Verify" for recurring, "Set up" for approval.
   - Enablement of submit: recurring requires ≥1 verifier AND the confirm checkbox AND a valid expiration; approval requires ≥1 verifier only.
   - On success: recurring closes the modal; approval keeps the modal open (it transitions to the Manage flow, typically showing Draft).

#### Manage flow (status ≠ none) — Recurring type

Shows: an explanatory line; "Verified by <name> <relative time>" (or "Last verified by <name> <time> (expired)" when expired), plus "Expires <date>" / "Expired <date>". Sections, each gated by permissions:

- **Verifiers** list (with add-picker and per-row remove when the viewer can manage; add capped at 5). Editing verifiers saves immediately.
- **Expiration** editor (manage only), with a "Save" button that appears only when the expiration was changed and the new value is valid. Uses the last verified date as the base for "next due" preview.
- **Confirm** checkbox (shown when the viewer can verify). If the stored mode is a fixed date that has already passed, a red note "The fixed expiration date has passed." is shown and the Verify button is disabled.
- Footer: "Remove verification" (destructive, manage only, confirmation dialog) on the left; "Verify" on the right (enabled only when confirm is checked and not blocked by a passed fixed date; button is red when the page is currently expired).

#### Manage flow — Approval type

Header line varies by status:

| Status | Shown context |
|---|---|
| draft | "No approval has been requested yet." OR, if previously returned, "Returned by <name> <time>" plus the italic rejection comment |
| in_approval | "Submitted by <name> <time>" |
| approved | "Approved by <name> <time>" |
| obsolete | "This document has been marked as obsolete." |

Sections:

- **Verifiers** list with add/remove, gated by manage permission AND status ≠ obsolete (verifiers are frozen once obsolete).
- When status = in_approval and viewer can verify: a confirm checkbox "I've reviewed this page for accuracy"; a "Reject" path that reveals a rejection-comment textarea (optional, max 500 chars) with "Confirm rejection" / "Cancel".
- Footer actions by status:

| Status | Primary actions (permission-gated) |
|---|---|
| draft | "Submit for approval" (needs submit permission) |
| in_approval | "Reject" (reveals comment form) and "Approve" (enabled only when confirm checked); both need verify permission |
| approved | "Re-submit for approval" (needs submit permission); "Mark obsolete" (needs mark-obsolete permission, confirmation dialog) |
| any, manage | "Remove verification" (destructive, confirmation dialog) |

Confirmation dialogs: "Remove verification" ("Are you sure you want to remove verification from this page?"). "Mark obsolete" warns it cannot be undone and that restoring requires removing and re-setting-up verification.

### 2.4 Verified-pages settings screen

A workspace-settings page titled "Verified pages" listing tracked pages. Contains a title-search text input (debounced ~300 ms). Space and type filters are defined in the data model but are currently not exposed in the UI. Results are shown in a table with cursor-based pagination (page size 50).

Table columns:

| Column | Content |
|---|---|
| Page | Page icon + title (links to the page); space name beneath. "Untitled" when title is empty |
| Verifiers | One avatar+name if a single verifier; an overlapping avatar group (up to 5 shown, "+N" overflow with tooltip listing the rest) if several; "—" if none |
| Verified until | For approval pages: "Indefinitely" when approved, else "—". For recurring pages: "Indefinitely" if no expiry, "Expired" if past, else the formatted expiry date |
| Status | A colored status badge |

Loading state shows skeleton rows; empty state shows a no-results row.

Status badge mapping on this screen: verified/approved → green; expiring → orange; expired/obsolete → red; draft → gray; in_approval → blue.

### 2.5 Expiration control (recurring type)

A mode selector with three options: "Period", "Fixed date", "Indefinitely".

- **Period:** an integer amount input plus a unit selector (Days / Weeks / Months / Years). Helper text previews "Re-verifies every N <unit> · Next due <short date>". Switching units clamps the amount down to that unit's max if it exceeds it.
- **Fixed date:** a date picker (minimum selectable = tomorrow). Helper text: "Expires on <long date>. Re-verifying won't change the deadline."
- **Indefinitely:** no extra input. Helper text: "Never expires. Verifiers can re-verify at any time."

Period amount limits per unit (min 1):

| Unit | Max amount | Days per unit (for next-due preview) |
|---|---|---|
| day | 3650 | 1 |
| week | 520 | 7 |
| month | 120 | 30 |
| year | 20 | 365 |

Invalid period amount shows red helper text "Maximum is <max> <unit> for this unit" and blocks submit/save.

## 3. HTTP API Consumed

All calls are POST with a JSON body; responses are JSON. Paths are relative to the API base (page namespace). Server returns HTTP 200 on success.

| Purpose | Path | Request body | Response |
|---|---|---|---|
| Get verification info for a page | `/pages/verification-info` | `{ pageId }` | Verification info object (§4.1) |
| Create/enable verification | `/pages/create-verification` | Setup payload (§4.2) | empty |
| Update verification config | `/pages/update-verification` | Update payload (§4.3) | empty |
| Remove verification | `/pages/delete-verification` | `{ pageId }` | empty |
| Verify / approve the page | `/pages/verify` | `{ pageId }` | empty |
| Submit for approval | `/pages/submit-for-approval` | `{ pageId }` | empty |
| Reject an approval request | `/pages/reject-approval` | `{ pageId, comment? }` | empty |
| Mark document obsolete | `/pages/mark-obsolete` | `{ pageId }` | empty |
| List tracked/verified pages | `/pages/verifications` | List params (§4.5) | Paginated list (§4.4) |

The people-picker in the verifier UI reuses the existing search-suggestions endpoint (users only), not a verification-specific route.

Error responses are expected to carry a human-readable `message`; the client surfaces it (or a generic fallback) as a toast notification. On any successful mutation the client re-fetches the page's verification info and shows a success toast.

**Server implementation status in this codebase:** only `/pages/verification-info` is currently implemented server-side (it validates page view access, loads the single verification row and its verifiers/related users, and returns the info object). The eight mutation/list endpoints above are consumed by the client but not yet implemented here — they must be built to complete the feature.

## 4. Client Data Shapes (interface contract)

Field names below are the JSON contract. All timestamps are ISO-8601 strings.

### 4.1 Verification info object (`/pages/verification-info` response)

| Field | Type | Notes |
|---|---|---|
| id | string? | verification record id |
| pageId | string? | |
| type | "expiring" \| "qms"? | workflow type |
| mode | "period" \| "fixed" \| "indefinite" \| null? | recurring only |
| periodAmount | number \| null? | recurring/period only |
| periodUnit | "day" \| "week" \| "month" \| "year" \| null? | |
| status | status enum | required; "none" when no record — see §4.6 |
| verifiedAt | string \| null? | last verified/approved time |
| verifiedBy | user-ref \| null? | |
| expiresAt | string \| null? | |
| requestedAt | string \| null? | approval submitted time |
| requestedBy | user-ref \| null? | |
| rejectedAt | string \| null? | |
| rejectedBy | user-ref \| null? | |
| rejectionComment | string \| null? | |
| verifiers | verifier[]? | |
| permissions | permissions object | see below |

**user-ref:** `{ id, name, avatarUrl }` (name falls back to email if the user has no name).

**verifier:** `{ id, name, avatarUrl, email }`.

**permissions:** `{ canVerify, canManage, canSubmitForApproval, canMarkObsolete }` — all booleans (§5).

When there is no verification record the server returns `{ status: "none", permissions, verifiers: [] }`. When a record exists but has no explicit status, the effective status defaults to "draft".

### 4.2 Setup payload (`/pages/create-verification`)

| Field | Type | Notes |
|---|---|---|
| pageId | string | required |
| type | "expiring" \| "qms" | |
| mode | "period" \| "fixed" \| "indefinite" | recurring only; omitted for approval type |
| periodAmount | number | only when mode = period |
| periodUnit | period-unit | only when mode = period |
| fixedExpiresAt | string (ISO) | only when mode = fixed |
| verifierIds | string[] | required, ≥1, ≤5 |

### 4.3 Update payload (`/pages/update-verification`)

Same optional shape as setup minus `type`: `{ pageId, mode?, periodAmount?, periodUnit?, fixedExpiresAt?, verifierIds? }`. Sending only `verifierIds` replaces the full verifier set (used by inline add/remove). Sending expiration fields updates the schedule.

### 4.4 List item (`/pages/verifications` items)

| Field | Type |
|---|---|
| id | string |
| pageId | string |
| spaceId | string |
| type | "expiring" \| "qms" |
| status | status enum \| null |
| mode | mode enum \| null |
| periodAmount | number \| null |
| periodUnit | period-unit \| null |
| verifiedAt | string \| null |
| expiresAt | string \| null |
| createdAt | string |
| pageTitle | string \| null |
| pageSlugId | string |
| pageIcon | string \| null |
| spaceName | string |
| spaceSlug | string |
| verifiers | user-ref[] |

Wrapped in a paginated envelope: `{ items: [...], meta: { hasPrevPage, hasNextPage, nextCursor, ... } }`.

### 4.5 List params (`/pages/verifications` request)

`{ spaceIds?: string[], verifierId?: string, type?: "expiring"|"qms", cursor?: string, beforeCursor?: string, limit?: number, query?: string }`. Client sends `limit: 50`, optional `cursor`, and `query` for title search; space/type filters are wired but not currently sent.

### 4.6 Enumerations

- **status:** verified, expiring, expired, draft, in_approval, approved, obsolete, none.
- **type:** expiring (recurring), qms (approval).
- **mode:** period, fixed, indefinite.
- **period-unit:** day, week, month, year.

## 5. Permissions / Roles

Permission booleans are computed by the server and returned inside the info object; the client only reads them to decide which controls to show.

| Permission | Meaning | Server rule (current impl) |
|---|---|---|
| canVerify | May verify (recurring) or approve/reject (approval). Also drives whether the confirm checkbox appears | true when the current user is one of the assigned verifiers |
| canManage | May edit verifiers, edit expiration, and remove verification | true when the user can edit the page |
| canSubmitForApproval | May submit / re-submit an approval-type page | true when the user can edit the page |
| canMarkObsolete | May mark an approved document obsolete | true when the user can edit the page |

Access to `/pages/verification-info` itself requires page view permission (404 if the page is missing or deleted). Feature availability is additionally gated by the workspace plan/license flag on the client before any of the above matters.

Verifier-management UI is additionally frozen when an approval-type document is obsolete, regardless of canManage.

## 6. Integration Points in Our Client

- **Page header:** the verification badge/indicator sits beside the page title, reading the current page via the route slug and the page query.
- **Page action menu:** an "Add/Edit verification" entry that opens the same modal.
- **Workspace settings navigation:** a "Verified pages" list screen (route + settings menu entry) using cursor pagination and the shared settings title/layout components.
- **People search:** the verifier picker reuses the existing user search-suggestions query (users only, groups excluded, debounced).
- **Current-user atom:** used to pre-seed the setup verifier list with the current user.
- **Feature-flag + upgrade-label hooks:** used to gate and to render the locked/upgrade states.
- **Notifications:** success/error toasts on every mutation; server-side notification/email hooks exist for expiring/expired reminders (out of scope for the client UI but part of the wider feature).

## 7. Edge Cases & Validation

- A page may have at most one verification record (page id is unique in storage).
- Setup requires at least one verifier; the current user is auto-added but may be removed as long as ≥1 remains. Verifier count is capped at 5; the add-picker disappears at the cap and duplicate additions are ignored.
- Recurring setup cannot be submitted unless the "reviewed for accuracy" checkbox is ticked and the expiration is valid; approval setup needs only verifiers.
- Period amount must be an integer between 1 and the per-unit maximum (day 3650 / week 520 / month 120 / year 20). Changing unit down-clamps an over-limit amount. Invalid amount blocks submit and shows a red max-limit hint.
- Fixed date must be strictly in the future (min selectable = tomorrow). If a stored fixed date has already passed, the Verify action is disabled and a red "the fixed expiration date has passed" note is shown; re-verifying a fixed-date page does not move the deadline.
- Expiration "Save" in the manage view appears only when the value actually changed and is valid; verifier add/remove persists immediately without an explicit save.
- Rejection comment is optional and limited to 500 characters; an empty comment is sent as absent.
- Approval workflow transitions: Draft can be submitted; In Approval can be approved (confirm required) or rejected (with optional comment, returns to Draft and records who/when/why); Approved can be re-submitted or marked obsolete; Obsolete is terminal (only removing and re-setting-up verification restores it), and marking obsolete is guarded by a confirmation dialog stating it cannot be undone.
- Removing verification and marking obsolete both require an explicit confirmation dialog.
- Setup success behavior differs by type: recurring closes the modal, approval keeps it open (now in Draft) so the user can continue to submit for approval.
- Feature-gated (unlicensed) state: header control is a disabled button with an upgrade tooltip (never silently interactive), menu item disabled with upgrade tooltip, and read-only viewers see nothing rather than a locked control.
- List screen: "Untitled" fallback for empty page titles; "Indefinitely"/"Expired"/date logic for the "Verified until" column differs between recurring and approval types; approval pages show a verified-until value only once approved.
- Any mutation error surfaces the server `message` (or a generic per-action fallback) as a red toast; successes invalidate and refetch the page's verification info.
