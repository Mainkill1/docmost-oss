import {
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";
import {
  getBaseInfo,
  listViews,
} from "@/features/base/services/base-api";
import { baseKeys } from "@/features/base/queries/base-query-keys";
import type { IBase, IBaseView } from "@/features/base/types/base.types";

/** Load a base's schema/meta (name, icon, properties[], views[], permissions). */
export function useBaseInfo(
  pageId: string | undefined,
): UseQueryResult<IBase, Error> {
  return useQuery({
    queryKey: baseKeys.info(pageId ?? ""),
    queryFn: () => getBaseInfo({ pageId: pageId as string }),
    enabled: !!pageId,
    // schema changes are announced via WS (schema:bumped, Unit I) which
    // invalidates this key; a short staleTime avoids redundant refetch churn.
    staleTime: 60 * 1000,
  });
}

/**
 * Load a base's views. `/bases/info` already embeds `views[]`; this standalone
 * query exists for the view-tab bar to refetch/optimistically mutate views
 * without re-pulling the whole base. Seeded from the info cache when present.
 */
export function useBaseViews(
  pageId: string | undefined,
): UseQueryResult<IBaseView[], Error> {
  return useQuery({
    queryKey: baseKeys.views(pageId ?? ""),
    queryFn: () => listViews({ pageId: pageId as string }),
    enabled: !!pageId,
    staleTime: 60 * 1000,
  });
}
