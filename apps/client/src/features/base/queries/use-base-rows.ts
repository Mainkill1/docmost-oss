import { useEffect, useMemo } from "react";
import { useSetAtom } from "jotai";
import {
  useInfiniteQuery,
  type InfiniteData,
} from "@tanstack/react-query";
import { listRows } from "@/features/base/services/base-api";
import { baseKeys } from "@/features/base/queries/base-query-keys";
import { mergeReferencesAtom } from "@/features/base/atoms/base-atoms";
import type {
  FilterNode,
  IBaseRow,
  IBaseSort,
  ListRowsRes,
} from "@/features/base/types/base.types";

/** Server default; the table view (D) may request a smaller/larger window. */
export const DEFAULT_ROW_PAGE_SIZE = 100;

export interface UseBaseRowsOptions {
  filter?: FilterNode;
  sorts?: IBaseSort[];
  limit?: number;
  enabled?: boolean;
}

/**
 * KEYSET / infinite rows stream.
 *
 * The base never materialises the whole table: each page is one indexed,
 * server-filtered/sorted query returning up to `limit` rows plus an opaque
 * `nextCursor` (keyset, not offset). `getNextPageParam` follows `nextCursor`
 * while `hasMore` is true — Unit D's virtualiser calls `fetchNextPage` as the
 * user scrolls. `filter`/`sorts` are part of the query key, so switching a
 * view's draft filter fetches an independent cursor stream.
 *
 * The `references` side-table shipped with each page (users/pages id -> info)
 * is merged into the per-base reference store atom so cell renderers resolve
 * person/page/lastEditedBy ids without an N+1 fetch.
 */
export function useBaseRows(
  pageId: string | undefined,
  opts: UseBaseRowsOptions = {},
) {
  const mergeReferences = useSetAtom(mergeReferencesAtom);
  const limit = opts.limit ?? DEFAULT_ROW_PAGE_SIZE;

  const query = useInfiniteQuery<
    ListRowsRes,
    Error,
    InfiniteData<ListRowsRes, string | undefined>,
    ReturnType<typeof baseKeys.rows>,
    string | undefined
  >({
    queryKey: baseKeys.rows(pageId ?? "", {
      filter: opts.filter,
      sorts: opts.sorts,
    }),
    enabled: !!pageId && opts.enabled !== false,
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      listRows({
        pageId: pageId as string,
        cursor: pageParam,
        limit,
        filter: opts.filter,
        sorts: opts.sorts,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.nextCursor ?? undefined : undefined,
  });

  // Merge references from every loaded page into the base's reference store.
  // Keyed on the last page's cursor identity so we merge as pages arrive.
  useEffect(() => {
    if (!pageId || !query.data) return;
    for (const page of query.data.pages) {
      mergeReferences({ pageId, references: page.references });
    }
  }, [pageId, query.data, mergeReferences]);

  const rows: IBaseRow[] = useMemo(
    () => query.data?.pages.flatMap((p) => p.items) ?? [],
    [query.data],
  );

  return { ...query, rows };
}
