import { useCallback, useEffect, useRef, useState } from "react";
import { useUpdateTemplateMutation } from "@/features/template/queries/template-query.ts";
import {
  IUpdateTemplateInput,
  TemplateDocument,
} from "@/features/template/types/template.types.ts";

/** Debounce window for autosave; each edit resets the timer (§2.4). */
export const TEMPLATE_AUTOSAVE_DELAY_MS = 30_000;
/** How long the "Saved" confirmation lingers before fading to idle. */
const SAVED_FADE_MS = 3_000;

export type TemplateSaveStatus = "idle" | "saving" | "saved" | "error";

/** A snapshot the editor stages before flushing it to the server. */
export interface ITemplateDraft {
  title: string;
  icon?: string | null;
  content?: TemplateDocument | null;
  /** `undefined` ⇒ leave scope unchanged; `null` ⇒ move to Global. */
  spaceId?: string | null;
}

export interface IUseTemplateAutosave {
  status: TemplateSaveStatus;
  isDirty: boolean;
  /** Mark the current draft dirty and (re)arm the debounced save. */
  markDirty: (draft: ITemplateDraft) => void;
  /** Force an immediate save (e.g. the "Retry" affordance). */
  saveNow: () => void;
}

/**
 * Editor autosave state machine (§2.4). Owns the dirty flag, the debounce
 * timer, the save-status indicator, and the leave-guards (unmount flush +
 * beforeunload prompt). It deliberately holds the pending draft in a ref so
 * flushing on unmount always saves the latest snapshot without a stale closure.
 *
 * A save only fires when dirty AND the title is non-blank; blank-title edits
 * stay pending rather than erroring (§7).
 */
export function useTemplateAutosave(templateId: string): IUseTemplateAutosave {
  const updateMutation = useUpdateTemplateMutation();
  const [status, setStatus] = useState<TemplateSaveStatus>("idle");
  const [isDirty, setIsDirty] = useState(false);

  const draftRef = useRef<ITemplateDraft | null>(null);
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const flush = useCallback(() => {
    const draft = draftRef.current;
    if (!dirtyRef.current || !draft) return;
    // Refuse to save a blank title — keep the edit pending (§7).
    if (!draft.title.trim()) return;

    clearTimer();
    const payload: IUpdateTemplateInput = {
      templateId,
      title: draft.title,
      icon: draft.icon,
      content: draft.content,
    };
    // Only include spaceId when the caller explicitly staged a scope change;
    // `undefined` must not be sent (that would leave scope unchanged, but we
    // avoid the key entirely to keep the payload honest).
    if (draft.spaceId !== undefined) payload.spaceId = draft.spaceId;

    setStatus("saving");
    // Optimistically clear dirty; a failure re-arms it via onError below.
    dirtyRef.current = false;
    setIsDirty(false);

    updateMutation.mutate(payload, {
      onSuccess: () => {
        setStatus("saved");
        if (fadeRef.current) clearTimeout(fadeRef.current);
        fadeRef.current = setTimeout(() => {
          // Don't stomp a newer in-flight save.
          setStatus((s) => (s === "saved" ? "idle" : s));
        }, SAVED_FADE_MS);
      },
      onError: () => {
        setStatus("error");
        dirtyRef.current = true;
        setIsDirty(true);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId]);

  const markDirty = useCallback(
    (draft: ITemplateDraft) => {
      draftRef.current = draft;
      dirtyRef.current = true;
      setIsDirty(true);
      clearTimer();
      timerRef.current = setTimeout(flush, TEMPLATE_AUTOSAVE_DELAY_MS);
    },
    [flush],
  );

  const saveNow = useCallback(() => flush(), [flush]);

  // Warn before leaving the tab with unsaved edits (§2.4 / §7).
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  // Flush on unmount if still dirty so navigating away persists the draft.
  useEffect(() => {
    return () => {
      clearTimer();
      if (fadeRef.current) clearTimeout(fadeRef.current);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush]);

  return { status, isDirty, markDirty, saveNow };
}
