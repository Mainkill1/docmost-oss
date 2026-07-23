import { useQueryClient } from "@tanstack/react-query";
import { IPage } from "@/features/page/types/page.types.ts";

export interface IPageRestrictionState {
  /** The page carries (or inherits, per the server flag) a restriction. */
  isRestricted: boolean;
}

/**
 * Read-only lens over the shared page-detail cache for the lock badge and
 * publish gating, without triggering a fetch. Reads `page.permissions.hasRestriction`
 * exactly as the spec prescribes; returns `false` when the page is not cached.
 *
 * Integration code (toolbar Share button, Publish tab) can consume this to
 * drive the badge and to block publishing while restricted — kept here so the
 * page-permission feature owns the derivation.
 */
export function usePageRestrictionState(
  pageId: string | undefined,
): IPageRestrictionState {
  const queryClient = useQueryClient();
  if (!pageId) return { isRestricted: false };
  const page = queryClient.getQueryData<IPage>(["pages", pageId]);
  return { isRestricted: page?.permissions?.hasRestriction ?? false };
}
