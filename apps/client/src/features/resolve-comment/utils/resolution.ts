import {
  ResolvableThread,
  ThreadAnchorState,
  ThreadResolution,
} from "@/features/resolve-comment/types";

/** A thread is resolved iff its resolution timestamp is present (spec §4). */
export function isThreadResolved(thread: ThreadResolution | null | undefined): boolean {
  return thread?.resolvedAt != null;
}

/** Only parent comments are resolvable; replies inherit the parent's state (spec §1). */
export function isParentThread(thread: ResolvableThread): boolean {
  return thread.parentCommentId == null;
}

/**
 * Partition parent threads into open vs. resolved groupings (spec §2).
 * Replies are excluded — they are never independently resolvable.
 */
export function partitionThreads<T extends ResolvableThread>(
  comments: T[],
): { open: T[]; resolved: T[] } {
  const parents = comments.filter(isParentThread);
  return {
    open: parents.filter((c) => !isThreadResolved(c)),
    resolved: parents.filter((c) => isThreadResolved(c)),
  };
}

/**
 * Derive the anchor state of a thread from whether its highlight mark is present.
 * (synthesis §4 — orphaned inline anchors surface as "Unanchored" rather than vanishing.)
 */
export function getThreadAnchorState(
  thread: ResolvableThread,
  hasMark: boolean,
): ThreadAnchorState {
  if (!thread.selection) return "page-level";
  return hasMark ? "anchored" : "unanchored";
}
