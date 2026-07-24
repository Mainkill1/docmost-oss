import { useAtomValue } from "jotai";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import { useBaseRows } from "@/features/base/queries/use-base-rows";
import {
  resolveViewDraft,
  viewDraftAtomFamily,
  viewDraftKey,
  type ViewDraft,
} from "@/features/base/atoms/view-draft-atoms";
import type { IBase, IBaseView } from "@/features/base/types/base.types";

const NO_DRAFT_KEY = "__none__";

/**
 * A table view owns its own row fetching (per the view-registry contract). This
 * hook layers the user's local-first view draft (filter/sorts) over the saved
 * view baseline exactly like the base-page resolver, then feeds the effective
 * filter/sorts into the keyset/infinite `useBaseRows` stream.
 *
 * Because the query key is derived from the same effective filter/sorts, this
 * shares the resolver's cache entry (no duplicate fetch): TanStack Query
 * deduplicates identical infinite-query keys.
 */
export function useViewRows(base: IBase, view: IBaseView) {
  const user = useAtomValue(userAtom);

  const draftKey =
    user?.id && base.pageId && view
      ? viewDraftKey(user.id, base.pageId, view.id)
      : NO_DRAFT_KEY;
  const draft: ViewDraft = useAtomValue(viewDraftAtomFamily(draftKey));

  const resolved = resolveViewDraft(
    draftKey === NO_DRAFT_KEY ? undefined : draft,
    view,
  );

  const query = useBaseRows(base.pageId, {
    filter: resolved.filter,
    sorts: resolved.sorts,
  });

  return {
    ...query,
    /** true when a sort is active — row drag-reorder is meaningless then. */
    hasActiveSort: !!(resolved.sorts && resolved.sorts.length),
  };
}
