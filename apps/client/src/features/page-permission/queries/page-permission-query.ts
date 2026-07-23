import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  UseQueryResult,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { IPage } from "@/features/page/types/page.types.ts";
import {
  addPagePermission,
  getPagePermissionMembers,
  getPageRestrictionInfo,
  removePagePermission,
  removePageRestriction,
  restrictPage,
  updatePagePermission,
} from "@/features/page-permission/services/page-permission-service.ts";
import {
  IAddPagePermissionInput,
  IPageRestrictionInfo,
  IRemovePagePermissionInput,
  IUpdatePagePermissionInput,
} from "@/features/page-permission/types/page-permission.types.ts";

const MEMBERS_PAGE_SIZE = 25;

/** Cache keys owned by this feature (page cache key `["pages", pageId]` is shared). */
export const pagePermissionKeys = {
  info: (pageId: string) => ["page-permission-info", pageId] as const,
  members: (pageId: string) => ["page-permission-members", pageId] as const,
};

function errorMessage(error: unknown, fallback: string): string {
  return (
    (error as { response?: { data?: { message?: string } } })?.response?.data
      ?.message ?? fallback
  );
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export function usePageRestrictionInfoQuery(
  pageId: string | undefined,
  enabled = true,
): UseQueryResult<IPageRestrictionInfo, Error> {
  return useQuery({
    queryKey: pagePermissionKeys.info(pageId ?? ""),
    queryFn: () => getPageRestrictionInfo(pageId as string),
    enabled: !!pageId && enabled,
  });
}

export function usePagePermissionMembersQuery(
  pageId: string | undefined,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: pagePermissionKeys.members(pageId ?? ""),
    queryFn: ({ pageParam }) =>
      getPagePermissionMembers({
        pageId: pageId as string,
        cursor: pageParam,
        limit: MEMBERS_PAGE_SIZE,
      }),
    enabled: !!pageId && enabled,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage
        ? (lastPage.meta.nextCursor ?? undefined)
        : undefined,
    placeholderData: keepPreviousData,
  });
}

/* ------------------------------------------------------------------ */
/* Cache helpers                                                       */
/* ------------------------------------------------------------------ */

function usePermissionCacheSync() {
  const queryClient = useQueryClient();

  /** Reflect a restrict/unrestrict onto the shared page-detail cache flag. */
  const setPageRestriction = (pageId: string, hasRestriction: boolean) => {
    queryClient.setQueryData<IPage>(["pages", pageId], (old) => {
      if (!old) return old;
      return {
        ...old,
        permissions: {
          canEdit: old.permissions?.canEdit ?? false,
          hasRestriction,
        },
      };
    });
  };

  const invalidateInfo = (pageId: string) =>
    queryClient.invalidateQueries({
      queryKey: pagePermissionKeys.info(pageId),
    });

  const invalidateMembers = (pageId: string) =>
    queryClient.invalidateQueries({
      queryKey: pagePermissionKeys.members(pageId),
    });

  const clearMembers = (pageId: string) =>
    queryClient.removeQueries({
      queryKey: pagePermissionKeys.members(pageId),
    });

  return { setPageRestriction, invalidateInfo, invalidateMembers, clearMembers };
}

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

export function useRestrictPageMutation() {
  const { t } = useTranslation();
  const cache = usePermissionCacheSync();

  return useMutation<void, Error, string>({
    mutationFn: (pageId) => restrictPage(pageId),
    onSuccess: (_data, pageId) => {
      cache.setPageRestriction(pageId, true);
      cache.invalidateInfo(pageId);
      cache.clearMembers(pageId);
    },
    onError: (error) => {
      notifications.show({
        message: errorMessage(error, t("Could not lock the page")),
        color: "red",
      });
    },
  });
}

export function useRemovePageRestrictionMutation() {
  const { t } = useTranslation();
  const cache = usePermissionCacheSync();

  return useMutation<void, Error, string>({
    mutationFn: (pageId) => removePageRestriction(pageId),
    onSuccess: (_data, pageId) => {
      cache.setPageRestriction(pageId, false);
      cache.invalidateInfo(pageId);
      cache.clearMembers(pageId);
    },
    onError: (error) => {
      notifications.show({
        message: errorMessage(error, t("Could not lift the restriction")),
        color: "red",
      });
    },
  });
}

export function useAddPagePermissionMutation() {
  const { t } = useTranslation();
  const cache = usePermissionCacheSync();

  return useMutation<void, Error, IAddPagePermissionInput>({
    mutationFn: (data) => addPagePermission(data),
    onSuccess: (_data, variables) => {
      cache.invalidateMembers(variables.pageId);
      cache.invalidateInfo(variables.pageId);
    },
    onError: (error) => {
      notifications.show({
        message: errorMessage(error, t("Could not grant access to those members")),
        color: "red",
      });
    },
  });
}

export function useRemovePagePermissionMutation() {
  const { t } = useTranslation();
  const cache = usePermissionCacheSync();

  return useMutation<void, Error, IRemovePagePermissionInput>({
    mutationFn: (data) => removePagePermission(data),
    onSuccess: (_data, variables) => {
      cache.invalidateMembers(variables.pageId);
      cache.invalidateInfo(variables.pageId);
    },
    onError: (error) => {
      notifications.show({
        message: errorMessage(error, t("Could not revoke that member's access")),
        color: "red",
      });
    },
  });
}

export function useUpdatePagePermissionMutation() {
  const { t } = useTranslation();
  const cache = usePermissionCacheSync();

  return useMutation<void, Error, IUpdatePagePermissionInput>({
    mutationFn: (data) => updatePagePermission(data),
    onSuccess: (_data, variables) => {
      cache.invalidateMembers(variables.pageId);
    },
    onError: (error) => {
      notifications.show({
        message: errorMessage(error, t("Could not change the role")),
        color: "red",
      });
    },
  });
}
