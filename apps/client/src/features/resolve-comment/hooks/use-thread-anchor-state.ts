import { useEffect, useState } from "react";
import { useAtomValue } from "jotai";
import type { Editor } from "@tiptap/core";
import { pageEditorAtom } from "@/features/editor/atoms/editor-atoms";
import {
  documentHasCommentMark,
} from "@/features/resolve-comment/utils/editor-mark";
import { getThreadAnchorState } from "@/features/resolve-comment/utils/resolution";
import {
  ResolvableThread,
  ThreadAnchorState,
} from "@/features/resolve-comment/types";

/**
 * Track whether an inline thread's highlight mark still exists in the body.
 * Re-checks on every editor update so an anchor that gets edited/deleted flips to
 * "unanchored" live (synthesis §4). Page-level comments report "page-level".
 */
export function useThreadAnchorState(
  comment: ResolvableThread,
  editorOverride?: Editor | null,
): ThreadAnchorState {
  const fallbackEditor = useAtomValue(pageEditorAtom);
  const editor = editorOverride ?? fallbackEditor;

  const [hasMark, setHasMark] = useState(() =>
    documentHasCommentMark(comment.id),
  );

  useEffect(() => {
    const check = () => setHasMark(documentHasCommentMark(comment.id));
    check();
    if (!editor) return;
    editor.on("update", check);
    return () => {
      editor.off("update", check);
    };
  }, [editor, comment.id]);

  return getThreadAnchorState(comment, hasMark);
}
