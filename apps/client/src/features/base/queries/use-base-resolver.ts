import { useEffect } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import { useBaseInfo } from "@/features/base/queries/use-base-info";
import { useBaseRows } from "@/features/base/queries/use-base-rows";
import {
  activeBaseAtom,
  currentViewIdAtomFamily,
} from "@/features/base/atoms/base-atoms";
import {
  resolveViewDraft,
  viewDraftAtomFamily,
  viewDraftKey,
  type ViewDraft,
} from "@/features/base/atoms/view-draft-atoms";
import type { IBaseView } from "@/features/base/types/base.types";

const NO_DRAFT_KEY = "__none__";

/**
 * Base-page resolver: loads base info + selects the current view + fetches the
 * first keyset page of rows (filter/sorts layered from the local view draft) in
 * one hook, so the base-page shell mounts with a single dependency.
 *
 * - current-view id is persisted per base in `currentViewIdAtomFamily`; it
 *   defaults to the first view once info loads.
 * - the local view draft (per user/base/view) is layered over the saved view
 *   baseline via `resolveViewDraft`; `isDirty`/`draftKey` are surfaced so the
 *   save/discard banner (Unit G) can hook in.
 */
export function useBaseResolver(pageId: string | undefined) {
  const info = useBaseInfo(pageId);
  const user = useAtomValue(userAtom);
  const setActiveBase = useSetAtom(activeBaseAtom);

  const [currentViewId, setCurrentViewId] = useAtom(
    currentViewIdAtomFamily(pageId ?? ""),
  );

  const views: IBaseView[] = info.data?.views ?? [];
  const currentView =
    views.find((v) => v.id === currentViewId) ?? views[0] ?? undefined;

  // Default the selection to the first view once info arrives.
  useEffect(() => {
    if (!currentViewId && views.length > 0) {
      setCurrentViewId(views[0].id);
    }
  }, [currentViewId, views, setCurrentViewId]);

  // Mirror the loaded base into the module-level atom for non-hook consumers
  // (e.g. the realtime reconciler, Unit I).
  useEffect(() => {
    setActiveBase(info.data ?? null);
    return () => setActiveBase(null);
  }, [info.data, setActiveBase]);

  // Local-first draft for the current (user, base, view). atomFamily needs a
  // stable key on every render, so fall back to a sentinel when unresolved.
  const draftKey =
    user?.id && pageId && currentView
      ? viewDraftKey(user.id, pageId, currentView.id)
      : NO_DRAFT_KEY;
  const draft: ViewDraft = useAtomValue(viewDraftAtomFamily(draftKey));

  const resolved = resolveViewDraft(
    draftKey === NO_DRAFT_KEY ? undefined : draft,
    currentView,
  );

  const rowsQuery = useBaseRows(pageId, {
    filter: resolved.filter,
    sorts: resolved.sorts,
    enabled: !!currentView,
  });

  return {
    // base
    info,
    base: info.data,
    isLoading: info.isLoading || (!!currentView && rowsQuery.isLoading),
    isError: info.isError || rowsQuery.isError,
    // views
    views,
    currentView,
    currentViewId: currentView?.id,
    setCurrentViewId,
    // rows (keyset)
    rows: rowsQuery.rows,
    rowsQuery,
    // draft state (for Unit G's save/discard banner)
    draft,
    draftKey: draftKey === NO_DRAFT_KEY ? undefined : draftKey,
    resolvedFilter: resolved.filter,
    resolvedSorts: resolved.sorts,
    isDraftDirty: resolved.isDirty,
  };
}
