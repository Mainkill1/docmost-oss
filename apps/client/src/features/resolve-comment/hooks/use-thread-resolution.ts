import { useCallback } from "react";
import { useAtom, useAtomValue } from "jotai";
import type { Editor } from "@tiptap/core";
import { pageEditorAtom } from "@/features/editor/atoms/editor-atoms";
import { useResolveCommentMutation } from "@/features/resolve-comment/queries/use-resolve-comment";
import { applyResolvedMark } from "@/features/resolve-comment/utils/editor-mark";
import { isThreadResolved } from "@/features/resolve-comment/utils/resolution";
import { resolutionTagsAtom } from "@/features/resolve-comment/atoms/resolution-tags-atom";
import {
  ResolutionTag,
  ResolvableThread,
} from "@/features/resolve-comment/types";

interface UseThreadResolutionOptions {
  /** Editor handle for the body-mark update; falls back to the page editor atom. */
  editor?: Editor | null;
}

export interface ThreadResolutionController {
  /** Current resolved state (from the comment's resolution timestamp). */
  resolved: boolean;
  /** Session decision tag for this thread, if one was chosen. */
  tag?: ResolutionTag;
  /** Whether a resolve/re-open request is in flight. */
  isPending: boolean;
  /**
   * Toggle resolution. Optionally attach a decision tag when resolving; the tag is
   * ignored on re-open (re-opening clears everything, spec §7).
   */
  toggle: (tag?: ResolutionTag) => Promise<void>;
}

/**
 * The orchestration seam for a single thread's resolution. Composes:
 *  - the optimistic mutation (cache + toasts),
 *  - the immediate body-mark update on the acting user's screen (spec §2 step 4),
 *  - our client-side decision-tag memory (synthesis §4).
 *
 * Ordered so that a failed request rolls back the tag and body mark to match the
 * cache rollback the mutation performs, leaving no partial state (spec §7).
 */
export function useThreadResolution(
  comment: ResolvableThread,
  options: UseThreadResolutionOptions = {},
): ThreadResolutionController {
  const mutation = useResolveCommentMutation();
  const fallbackEditor = useAtomValue(pageEditorAtom);
  const editor = options.editor ?? fallbackEditor;
  const [tags, setTags] = useAtom(resolutionTagsAtom);

  const resolved = isThreadResolved(comment);
  const priorTag = tags[comment.id];

  const toggle = useCallback(
    async (nextTag?: ResolutionTag) => {
      const nextResolved = !resolved;

      // 1. optimistic decision-tag memory
      setTags((prev) => {
        const copy = { ...prev };
        if (nextResolved && nextTag) copy[comment.id] = nextTag;
        else delete copy[comment.id];
        return copy;
      });

      // 2. optimistic body-mark flip (silently skipped if editor/mark absent)
      applyResolvedMark(editor, comment.id, nextResolved);

      try {
        // 3. authoritative toggle (absolute intent, not a blind flip — spec §7)
        await mutation.mutateAsync({
          commentId: comment.id,
          pageId: comment.pageId,
          resolved: nextResolved,
        });
      } catch (error) {
        // roll back the two local side effects; mutation rolled back the cache
        applyResolvedMark(editor, comment.id, resolved);
        setTags((prev) => {
          const copy = { ...prev };
          if (resolved && priorTag) copy[comment.id] = priorTag;
          else delete copy[comment.id];
          return copy;
        });
        throw error;
      }
    },
    [resolved, priorTag, comment.id, comment.pageId, editor, mutation, setTags],
  );

  return { resolved, tag: priorTag, isPending: mutation.isPending, toggle };
}
