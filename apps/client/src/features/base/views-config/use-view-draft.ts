import { useMemo } from "react";
import { useAtom, useAtomValue } from "jotai";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import type {
  FilterNode,
  IBase,
  IBaseSort,
  IBaseView,
} from "@/features/base/types/base.types";
import {
  resolveViewDraft,
  viewDraftAtomFamily,
  viewDraftKey,
  type ResolvedViewState,
} from "@/features/base/atoms/view-draft-atoms";

/**
 * Bases — local-first view-draft hook (Work Unit G).
 *
 * Wraps the frozen per-(user,base,view) draft atom: reads the effective
 * filter/sorts (draft layered over the saved view) plus dirtiness, and exposes
 * setters that write to the *draft* only — so exploring filter/sort does not
 * mutate the shared view. Column layout is NOT part of the draft (the frozen
 * `ViewDraft` carries filter+sorts only); the toolbar persists columns directly.
 */

export interface UseViewDraft extends ResolvedViewState {
  /** override the draft filter (null = cleared / no filter). */
  setFilter: (node: FilterNode | null) => void;
  /** override the draft sorts (empty array = cleared). */
  setSorts: (sorts: IBaseSort[]) => void;
  /** reset the draft so it re-inherits the saved view baseline. */
  discard: () => void;
}

export function useViewDraft(base: IBase, view: IBaseView): UseViewDraft {
  const user = useAtomValue(userAtom);
  const userId = user?.id ?? "anon";

  const key = viewDraftKey(userId, base.pageId, view.id);
  const draftAtom = useMemo(() => viewDraftAtomFamily(key), [key]);
  const [draft, setDraft] = useAtom(draftAtom);

  const resolved = resolveViewDraft(draft, view);

  return {
    ...resolved,
    setFilter: (node) =>
      setDraft((d) => ({ ...d, filter: node, updatedAt: Date.now() })),
    setSorts: (sorts) =>
      setDraft((d) => ({ ...d, sorts, updatedAt: Date.now() })),
    discard: () => setDraft({}),
  };
}
