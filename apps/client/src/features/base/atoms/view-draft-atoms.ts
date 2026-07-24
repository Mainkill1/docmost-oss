import { atomFamily, atomWithStorage } from "jotai/utils";
import type {
  FilterNode,
  IBaseSort,
  IBaseView,
} from "@/features/base/types/base.types";

/**
 * Bases — local-first view drafts (Unit K, consumed by Unit G's filter/sort UI).
 *
 * Each user gets a private draft of `filter` + `sorts` per (user, base, view),
 * persisted to localStorage and layered over the *saved* view baseline
 * (`view.config`). This lets a user explore filtering/sorting without mutating
 * the shared view; a banner (Unit G) offers save (persist draft -> view via
 * updateView) or discard (reset draft) based on dirty tracking.
 *
 * Layering rule: a draft field that is `undefined` **inherits** the saved
 * baseline; a field that is present (including `null`/empty) **overrides** it.
 * Dirtiness is a structural diff of the *effective* value vs the baseline, so a
 * draft that merely re-states the baseline is not dirty.
 */

export interface ViewDraft {
  /** undefined = inherit baseline filter; null/FilterNode = override. */
  filter?: FilterNode | null;
  /** undefined = inherit baseline sorts; array = override (empty = cleared). */
  sorts?: IBaseSort[] | null;
  /** epoch ms of the last local edit (for future conflict detection). */
  updatedAt?: number;
}

const emptyDraft = (): ViewDraft => ({});

/** Composite localStorage identity: user + base page + view. */
export function viewDraftKey(
  userId: string,
  pageId: string,
  viewId: string,
): string {
  return `${userId}::${pageId}::${viewId}`;
}

/**
 * Per-(user,base,view) draft atom. `atomFamily` param is the composite key from
 * `viewDraftKey`. Backed by localStorage under a stable `base-view-draft:` prefix.
 */
export const viewDraftAtomFamily = atomFamily((compositeKey: string) =>
  atomWithStorage<ViewDraft>(
    `base-view-draft:${compositeKey}`,
    emptyDraft(),
    undefined,
    { getOnInit: true },
  ),
);

// ---------------------------------------------------------------------------
// Pure resolution + dirty helpers (no React) — safe for hooks and the socket
// reconciler alike.
// ---------------------------------------------------------------------------

/** Stable structural equality via canonical JSON (filter/sort trees are small
 *  plain JSON). Good enough for dirty detection; avoids a deep-equal dep. */
function jsonEq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface ResolvedViewState {
  /** effective filter after layering the draft over the baseline. */
  filter?: FilterNode;
  /** effective sorts after layering the draft over the baseline. */
  sorts?: IBaseSort[];
  /** true when the effective value diverges from the saved view baseline. */
  isDirty: boolean;
}

/**
 * Layer a draft over a saved view and report the effective filter/sorts plus
 * whether it differs from the baseline. Passing `undefined` for `view` (not yet
 * loaded) resolves to the draft alone / not dirty.
 */
export function resolveViewDraft(
  draft: ViewDraft | undefined,
  view: IBaseView | undefined,
): ResolvedViewState {
  const baseFilter = view?.config?.filter;
  const baseSorts = view?.config?.sorts;

  const filter =
    draft?.filter !== undefined ? draft.filter ?? undefined : baseFilter;
  const sorts =
    draft?.sorts !== undefined ? draft.sorts ?? undefined : baseSorts;

  const filterDirty =
    draft?.filter !== undefined && !jsonEq(filter, baseFilter);
  const sortsDirty = draft?.sorts !== undefined && !jsonEq(sorts, baseSorts);

  return { filter, sorts, isDirty: filterDirty || sortsDirty };
}
