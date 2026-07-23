import { isEditorReady } from "@docmost/editor-ext";
import type { Editor } from "@tiptap/core";

/**
 * Flip the `resolved` attribute on every inline comment-mark segment that shares
 * this comment id, on the acting user's screen (spec §2 step 4, §4).
 *
 * Defensive by design (spec §7 "editor not ready / mark missing"): if the editor
 * is not mounted or the command is unavailable (e.g. a page-level comment with no
 * text selection), this silently no-ops while the persisted resolution still runs.
 *
 * @returns true if the mark command actually ran.
 */
export function applyResolvedMark(
  editor: Editor | null | undefined,
  commentId: string,
  resolved: boolean,
): boolean {
  if (!isEditorReady(editor)) return false;
  // The comment editor extension exposes this command; guard in case the
  // extension is absent so this module never hard-crashes an unrelated editor.
  const commands = editor!.commands as Record<string, unknown> & {
    setCommentResolved?: (id: string, value: boolean) => boolean;
  };
  if (typeof commands.setCommentResolved !== "function") return false;
  commands.setCommentResolved(commentId, resolved);
  return true;
}

/** Whether the document body currently renders a highlight mark for this comment. */
export function documentHasCommentMark(commentId: string): boolean {
  if (typeof document === "undefined") return false;
  return !!document.querySelector(
    `.comment-mark[data-comment-id="${commentId}"]`,
  );
}
