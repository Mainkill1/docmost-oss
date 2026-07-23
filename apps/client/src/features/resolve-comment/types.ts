/**
 * Clean-room data model for the resolve-comment module.
 *
 * We model resolution as a small, self-describing shape rather than reaching into
 * the full comment record. `ResolvableThread` is structurally compatible with our
 * existing `IComment` (a comment can be passed straight in), but this module never
 * depends on the comment feature's internal layout.
 */

/** Minimal identity of the user who resolved a thread (spec §4). */
export interface ResolverSummary {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

/**
 * The three always-consistent resolution fields. `resolvedAt != null` is the single
 * source of truth for whether a thread is resolved (spec §4).
 */
export interface ThreadResolution {
  resolvedAt?: Date | string | null;
  resolvedById?: string | null;
  resolvedBy?: ResolverSummary | null;
}

/** The subset of a comment this module operates on. */
export interface ResolvableThread extends ThreadResolution {
  id: string;
  pageId: string;
  /** null / undefined marks a parent (thread root); only parents are resolvable. */
  parentCommentId?: string | null;
  /** last-known quoted text of the inline anchor, if this was an inline comment. */
  selection?: string | null;
}

/** Request body for `POST /comments/resolve` (spec §3). */
export interface ResolveThreadRequest {
  commentId: string;
  pageId: string;
  resolved: boolean;
}

/** Server response: the full updated comment carrying the new resolution fields. */
export type ResolvedCommentResponse = ResolvableThread & {
  [key: string]: unknown;
};

/**
 * Our differentiation: resolving can carry a lightweight decision outcome so the
 * *why* survives (synthesis §4). Persisted client-side only for now — see the
 * TODO(cleanroom) in the api layer for the missing server field.
 */
export enum ResolutionTag {
  Fixed = "fixed",
  WontDo = "wont_do",
  Answered = "answered",
  Duplicate = "duplicate",
}

export interface ResolutionTagMeta {
  value: ResolutionTag;
  /** i18n key, resolved through react-i18next at render time. */
  labelKey: string;
  color: string;
}

export const RESOLUTION_TAGS: ResolutionTagMeta[] = [
  { value: ResolutionTag.Fixed, labelKey: "Fixed", color: "green" },
  { value: ResolutionTag.Answered, labelKey: "Answered", color: "blue" },
  { value: ResolutionTag.WontDo, labelKey: "Won't do", color: "gray" },
  { value: ResolutionTag.Duplicate, labelKey: "Duplicate", color: "grape" },
];

/**
 * Anchor state of an inline thread (synthesis §4: orphaned anchors survive as a
 * visible "Unanchored" state instead of vanishing).
 * - `anchored`     — the inline highlight mark still exists in the document body.
 * - `unanchored`   — the comment had a text selection but its mark is gone.
 * - `page-level`   — a page-level comment with no text anchor at all.
 */
export type ThreadAnchorState = "anchored" | "unanchored" | "page-level";
