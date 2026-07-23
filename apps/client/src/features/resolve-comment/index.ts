/**
 * resolve-comment — clean-room module for resolving / re-opening inline comment
 * threads. Self-contained: types, api, cache mutation, orchestration hooks, and
 * drop-in Mantine controls. Integration (wiring into the comment panel / menu /
 * editor) is a separate later step and lives outside this folder.
 */

// ---- Types & data model -----------------------------------------------------
export type {
  ResolverSummary,
  ThreadResolution,
  ResolvableThread,
  ResolveThreadRequest,
  ResolvedCommentResponse,
  ResolutionTagMeta,
  ThreadAnchorState,
} from "@/features/resolve-comment/types";
export {
  ResolutionTag,
  RESOLUTION_TAGS,
} from "@/features/resolve-comment/types";

// ---- Service ----------------------------------------------------------------
export { resolveThread } from "@/features/resolve-comment/api/resolve-comment-api";

// ---- Query / mutation -------------------------------------------------------
export {
  useResolveCommentMutation,
  resolveCommentsCacheKey,
} from "@/features/resolve-comment/queries/use-resolve-comment";

// ---- Hooks ------------------------------------------------------------------
export {
  useThreadResolution,
  type ThreadResolutionController,
} from "@/features/resolve-comment/hooks/use-thread-resolution";
export { useThreadAnchorState } from "@/features/resolve-comment/hooks/use-thread-anchor-state";
export { usePartitionedThreads } from "@/features/resolve-comment/hooks/use-partitioned-threads";
export { useResolutionEntitlement } from "@/features/resolve-comment/hooks/use-resolution-entitlement";

// ---- Pure utilities ---------------------------------------------------------
export {
  isThreadResolved,
  isParentThread,
  partitionThreads,
  getThreadAnchorState,
} from "@/features/resolve-comment/utils/resolution";
export {
  applyResolvedMark,
  documentHasCommentMark,
} from "@/features/resolve-comment/utils/editor-mark";

// ---- Atoms ------------------------------------------------------------------
export { resolutionTagsAtom } from "@/features/resolve-comment/atoms/resolution-tags-atom";

// ---- Components --------------------------------------------------------------
export { ResolveIconButton } from "@/features/resolve-comment/components/resolve-icon-button";
export { ResolveMenuItem } from "@/features/resolve-comment/components/resolve-menu-item";
export { ResolutionTagPicker } from "@/features/resolve-comment/components/resolution-tag-picker";
export { ResolutionTagBadge } from "@/features/resolve-comment/components/resolution-tag-badge";
export { ResolutionMeta } from "@/features/resolve-comment/components/resolution-meta";
export { ThreadAnchorBadge } from "@/features/resolve-comment/components/thread-anchor-badge";
