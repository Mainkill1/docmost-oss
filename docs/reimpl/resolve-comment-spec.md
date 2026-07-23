# Resolve-Comment Behavior Spec

Clean-room behavior specification for the **resolve / unresolve inline comment thread** feature. This document describes only observable behavior and interfaces so the feature can be reimplemented without reference to the original source. It contains no implementation.

---

## 1. Purpose & User-Facing Behavior

A comment thread anchored to a page (either a page-level comment or an inline comment attached to a text selection) can be marked **resolved** to signal that the discussion is finished and needs no further action. The same control can **re-open** (unresolve) a previously resolved thread.

- **What "resolved" means for the data:** the top-level (parent) comment of a thread carries a resolution state. Resolving stamps the moment of resolution and records the user who resolved it; re-opening clears both back to empty.
- **Granularity:** resolution applies to a whole thread and is stored on the **parent** comment only. Replies (child comments) are never independently resolvable; they inherit the parent thread's state.
- **Who sees the change:** resolution state is shared across all viewers of the page (persisted server-side and broadcast in real time), so a thread resolved by one user appears resolved to everyone.
- **Visual effect (comment panel):** resolved threads move out of the default "open" view into a separate "resolved" grouping. The resolve control renders in a distinct "resolved" appearance (a filled/positive-colored check) versus an "open" appearance (an outline/neutral-colored check).
- **Visual effect (document body):** an inline comment's highlight mark in the page text carries a resolved flag. When a thread is resolved the inline highlight is flagged resolved (so it can be de-emphasized or hidden); re-opening restores the active-highlight state. This body update happens immediately on the acting user's screen in addition to being persisted.
- **Notifications:** resolving a thread notifies the original author of the thread that their comment was resolved. Re-opening produces no such notification.
- **Audit:** resolving and re-opening are each recorded as distinct audit events with before/after resolution values.

---

## 2. UI / UX Flow

### Control placement

Two entry points toggle resolution, both shown only on the **parent** comment of a thread:

1. **Inline icon-button** rendered in the comment's header row, revealed on hover. It shows a check icon: outline/neutral when open, filled/positive when resolved. A tooltip reads "Resolve comment" when open and the re-open equivalent when resolved. The button shows a loading/disabled state while the request is in flight.
2. **Overflow ("more") menu item** in the per-comment action menu. The menu item's label and icon mirror the current state ("Resolve comment" / "Re-open comment", outline vs. filled check). When the resolution capability is not licensed/entitled, the menu item is shown **disabled** with an upgrade tooltip instead of being hidden.

Both entry points perform the identical toggle: send the opposite of the current resolution state.

### Resolved-state display and filtering

The comment panel presents two tabs/groupings:

| Grouping | Contents | Count indicator |
|----------|----------|-----------------|
| Open     | Parent comments with **no** resolution stamp | Badge with count (neutral color) |
| Resolved | Parent comments **with** a resolution stamp | Badge with count (positive color) |

- Only parent comments are partitioned; each parent renders with its replies nested beneath it inside whichever grouping it belongs to.
- The "Open" grouping is the default active tab.
- Each grouping shows an empty-state message ("No open comments." / "No resolved comments.") when it has zero threads.
- **Reply composer suppression:** the inline reply editor under a thread is hidden when the thread is resolved, so users cannot add replies to a resolved thread from the panel (re-open first to reply).

### Interaction sequence

1. User clicks the resolve icon or menu item on a parent comment.
2. The client optimistically flips the thread's resolution state (moving it between Open/Resolved groupings and updating the icon).
3. The client sends the toggle request to the server.
4. The client updates the inline body highlight's resolved flag for the acting user.
5. On success, a success toast is shown ("Comment resolved successfully" / re-open equivalent) and the cached thread is reconciled with the authoritative server values (resolution timestamp, resolver identity).
6. On failure, the optimistic change is rolled back and an error toast ("Failed to resolve comment") is shown.

---

## 3. HTTP API Consumed

A single endpoint toggles resolution in both directions.

**Request**

| Property | Value |
|----------|-------|
| Method | POST |
| Path | `/comments/resolve` |
| Auth | Authenticated session required (same auth as all comment endpoints) |
| Body field `commentId` | Identifier of the parent comment (UUID) |
| Body field `pageId` | Identifier of the page the comment belongs to (UUID) |
| Body field `resolved` | Boolean; `true` to resolve, `false` to re-open |

**Response** — HTTP 200 with the full updated comment object, including the resolution fields reflecting the new state:

| Field | Meaning |
|-------|---------|
| `id` | Comment identifier |
| `pageId` | Owning page identifier |
| `resolvedAt` | Timestamp of resolution, or null when open |
| `resolvedById` | Identifier of the user who resolved it, or null when open |
| `resolvedBy` | Embedded resolver user summary (id, name, avatar), or null when open |
| (plus all other standard comment fields) | content, creator, timestamps, etc. |

**Related endpoints used by the same panel** (context only, not part of this feature's mutation):

- `POST /comments` — list a page's comments (paginated); each returned comment includes the resolution fields above so the client can partition open vs. resolved on load.
- `POST /comments/info` — fetch a single comment including resolution fields.

**Real-time channel:** the server broadcasts a comment event (a "comment resolved" operation carrying the updated comment) to other connected clients viewing the page so their panels update without a manual refresh.

---

## 4. Client Data Shapes

The resolution state lives on the comment record as three related, always-consistent fields:

| Field | Type | Open value | Resolved value |
|-------|------|------------|----------------|
| `resolvedAt` | date / timestamp, optional | null | the moment of resolution |
| `resolvedById` | user id, optional | null | id of the resolving user |
| `resolvedBy` | user summary object, optional | null | `{ id, name, avatarUrl }` of the resolving user |

Rules:
- A thread is considered **resolved** iff `resolvedAt` is non-null. The client uses the presence of `resolvedAt` as the single source of truth for state and grouping.
- The three fields move together: all set on resolve, all cleared on re-open.
- For optimistic UI, the client may fill these with placeholder values before the server responds, then overwrite with authoritative values on success.

**Inline mark shape (document body):** the comment highlight mark in the page's rich-text content carries, in addition to its comment identifier, a boolean **resolved** attribute (default false). It is persisted in the serialized document as a presence/absence data attribute on the mark's element. Toggling resolution rewrites this attribute on every mark segment that shares the comment's identifier.

---

## 5. Permissions

Resolution is gated by two independent checks, both of which must pass.

**A. Feature entitlement (client-visible gating).**
Resolution is a licensed capability. When the workspace is not entitled to it, the resolve controls are either hidden (inline icon) or shown disabled with an upgrade prompt (menu item). Self-hosted/non-cloud deployments treat this capability as always available.

**B. Comment-write authorization (server-enforced).**
The resolve endpoint requires the same "can comment on this page" authorization used for creating and editing comments:
- A user who can **edit** the page may comment (and therefore resolve).
- A user who can only **view** the page may resolve **only if** the space has viewer-commenting enabled in its settings.
- Otherwise the request is rejected as forbidden.

Notes:
- There is **no** owner-only restriction on resolving. Any user who passes the comment-write check may resolve or re-open any thread on the page, regardless of who authored it. (This differs from editing, which is author-only, and deletion, which is author-or-space-admin.)
- The server validates that the referenced comment and page exist, returning not-found otherwise.

---

## 6. Integration Points in Our Client

The feature hooks into the existing comment subsystem at these seams:

- **Comment list item (per-comment renderer):** hosts both resolve entry points on parent comments and owns the toggle handler that (a) calls the resolve mutation and (b) updates the inline body mark. It reads the feature-entitlement flag to decide whether to render the controls.
- **Inline resolve control component:** the standalone hover icon-button; receives the editor handle, the comment id, the page id, and the current resolution timestamp; renders open vs. resolved appearance and drives the mutation.
- **Comment action menu:** the overflow menu; receives an `isResolved` flag, an `isParentComment` flag (so the item only appears on parents), and a resolve callback; renders the entitlement-gated / upgrade-tooltip variants.
- **Comment list container (tabbed panel):** performs the open-vs-resolved partitioning of parent comments, renders the two tab groupings with count badges and empty states, and suppresses the reply composer for resolved threads.
- **Resolve mutation hook / comment service:** wraps the `POST /comments/resolve` call, applies optimistic cache updates keyed by page, reconciles with the server response, and shows success/error toasts.
- **Rich-text editor comment extension:** exposes a command to set a comment mark's resolved attribute across the document; invoked after a successful toggle to reflect state in the page body.

---

## 7. Edge Cases

- **Replies never resolve independently:** the resolve controls appear only on parent comments; a thread's resolution is a property of the parent alone. Child comments show no resolve affordance.
- **Toggle idempotency by intent:** the request always carries the desired absolute state (`resolved` boolean = negation of current), not a blind flip, so concurrent duplicate clicks converge rather than ping-pong.
- **Optimistic rollback:** a failed request restores the exact prior cache (including grouping) and surfaces an error toast; no partial state remains.
- **Editor not ready / mark missing:** if the page editor is not mounted or no matching inline mark exists (e.g. a page-level comment with no text selection), the body-mark update is skipped silently while the persisted resolution still succeeds.
- **Entitlement absent:** with no feature entitlement the inline control is not rendered and the menu item is disabled with an upgrade tooltip; the mutation is never issued from the UI. (Server authorization is still the binding check if a request reaches it.)
- **Resolved thread is read-only for replies in the panel:** the reply editor is hidden under resolved threads; re-opening restores it.
- **Re-open sends no notification and stamps no resolver:** re-opening clears all three resolution fields and produces no author notification, unlike resolving.
- **Missing comment or page:** the server rejects a resolve targeting a non-existent comment or page as not-found; the client shows the generic failure toast on any non-success response.
- **Count badges reflect optimistic state:** the open/resolved counts update immediately with the optimistic change and correct themselves if the request is rolled back.
