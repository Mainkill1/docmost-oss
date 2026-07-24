import { useParams } from "react-router-dom";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { useBaseInfo } from "@/features/base/queries/use-base-info.ts";
import type { ISpace } from "@/features/space/types/space.types";

export interface SidebarSpace {
  /** The resolved space the sidebar should render for, if known. */
  space: ISpace | undefined;
  /** The space slug — from the URL on normal routes, or the base's space on `/base/:pageId`. */
  spaceSlug: string | undefined;
  /** True while the owning space is still being resolved (base info + space fetch). */
  isLoading: boolean;
}

/**
 * "Which space is the sidebar for?" — resolved uniformly across both route
 * shapes so the layout and the space sidebar can't drift:
 *
 *  - Normal routes (`/s/:spaceSlug/...`, `/s/:spaceSlug/p/:pageSlug`) carry the
 *    `spaceSlug` directly; resolve the space by slug as before.
 *  - The base route (`/base/:pageId`) carries only the base's page id and NO
 *    slug. A base is a page that belongs to a space, so read its `spaceId` from
 *    `useBaseInfo(pageId)` and load the space by that id. `getSpaceById` (behind
 *    `useGetSpaceBySlugQuery`) accepts both slugs and uuids, so the same query
 *    serves both cases.
 *
 * All hooks are called unconditionally; the per-query `enabled` flags keep the
 * unused branch inert (no base fetch on normal routes, no id fetch until the
 * base's spaceId is known).
 */
export function useSidebarSpace(): SidebarSpace {
  const { spaceSlug, pageId } = useParams();

  // Normal route: space is keyed by the slug in the URL.
  const bySlug = useGetSpaceBySlugQuery(spaceSlug);

  // Base route: no slug in the URL, so resolve the owning space via the base's
  // spaceId. Disabled (no request) whenever a slug is present.
  const baseInfo = useBaseInfo(spaceSlug ? undefined : pageId);
  const baseSpaceId = baseInfo.data?.spaceId;
  const byId = useGetSpaceBySlugQuery(baseSpaceId);

  if (spaceSlug) {
    return {
      space: bySlug.data,
      spaceSlug,
      isLoading: bySlug.isLoading,
    };
  }

  const space = byId.data;
  return {
    space,
    spaceSlug: space?.slug,
    // Flicker guard: report "loading" while the base info (and then the space
    // itself) is still in flight, so the sidebar holds instead of collapsing to
    // an empty shell before the space is known.
    isLoading:
      (!!pageId && baseInfo.isLoading) || (!!baseSpaceId && byId.isLoading),
  };
}
