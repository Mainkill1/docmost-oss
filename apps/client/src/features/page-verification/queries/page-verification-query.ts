import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  UseQueryResult,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import { getApiErrorMessage } from "@/lib/api-error.ts";
import {
  createVerification,
  deleteVerification,
  fetchVerificationInfo,
  fetchVerificationList,
  markObsolete,
  rejectApproval,
  submitForApproval,
  updateVerification,
  verifyPage,
} from "@/features/page-verification/api/page-verification-service";
import {
  CreateVerificationPayload,
  PageVerificationInfo,
  RejectApprovalPayload,
  UpdateVerificationPayload,
  VerificationListParams,
} from "@/features/page-verification/types";

export const verificationKeys = {
  all: ["page-verification"] as const,
  info: (pageId: string) => ["page-verification", "info", pageId] as const,
  list: (params: VerificationListParams) =>
    ["page-verification", "list", params] as const,
};

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useVerificationInfo(
  pageId: string | undefined,
  enabled = true,
): UseQueryResult<PageVerificationInfo, Error> {
  return useQuery({
    queryKey: verificationKeys.info(pageId ?? ""),
    queryFn: () => fetchVerificationInfo(pageId as string),
    enabled: !!pageId && enabled,
    staleTime: 30 * 1000,
  });
}

/** Cursor-paginated tracked-pages list (page size 50) for the settings screen. */
export function useVerificationList(
  params: Omit<VerificationListParams, "cursor">,
) {
  const query = useInfiniteQuery({
    queryKey: verificationKeys.list(params),
    queryFn: ({ pageParam }) =>
      fetchVerificationList({ ...params, cursor: pageParam, limit: 50 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage
        ? (lastPage.meta.nextCursor ?? undefined)
        : undefined,
  });

  const items = query.data?.pages.flatMap((p) => p.items) ?? [];

  return {
    items,
    meta: query.data?.pages.at(-1)?.meta,
    isLoading: query.isLoading,
    isError: query.isError,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
  };
}

// ---------------------------------------------------------------------------
// Mutation plumbing — shared toast + refetch behaviour
// ---------------------------------------------------------------------------

function useVerificationMutation<TVars extends { pageId: string }>(
  mutationFn: (vars: TVars) => Promise<void>,
  successMessage: string,
  fallbackError: string,
) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation<void, unknown, TVars>({
    mutationFn,
    onSuccess: (_data, vars) => {
      // Every successful mutation re-fetches the page's verification info.
      queryClient.invalidateQueries({
        queryKey: verificationKeys.info(vars.pageId),
      });
      queryClient.invalidateQueries({ queryKey: verificationKeys.all });
      notifications.show({ message: t(successMessage) });
    },
    onError: (error) => {
      notifications.show({
        message: getApiErrorMessage(error, t(fallbackError)),
        color: "red",
      });
    },
  });
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export function useCreateVerification() {
  return useVerificationMutation<CreateVerificationPayload>(
    createVerification,
    "Verification turned on",
    "We couldn't turn on verification",
  );
}

export function useUpdateVerification() {
  return useVerificationMutation<UpdateVerificationPayload>(
    updateVerification,
    "Verification changes saved",
    "We couldn't save your changes",
  );
}

export function useDeleteVerification() {
  return useVerificationMutation<{ pageId: string }>(
    ({ pageId }) => deleteVerification(pageId),
    "Verification turned off",
    "We couldn't turn off verification",
  );
}

export function useVerifyPage() {
  return useVerificationMutation<{ pageId: string }>(
    ({ pageId }) => verifyPage(pageId),
    "Page marked as verified",
    "We couldn't verify the page",
  );
}

export function useSubmitForApproval() {
  return useVerificationMutation<{ pageId: string }>(
    ({ pageId }) => submitForApproval(pageId),
    "Sent for approval",
    "We couldn't send it for approval",
  );
}

export function useRejectApproval() {
  return useVerificationMutation<RejectApprovalPayload>(
    rejectApproval,
    "Sent back to the author",
    "We couldn't return the request",
  );
}

export function useMarkObsolete() {
  return useVerificationMutation<{ pageId: string }>(
    ({ pageId }) => markObsolete(pageId),
    "Page marked obsolete",
    "We couldn't mark it obsolete",
  );
}
