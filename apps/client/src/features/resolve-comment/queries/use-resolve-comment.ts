import {
  useMutation,
  useQueryClient,
  InfiniteData,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { currentUserAtom } from "@/features/user/atoms/current-user-atom.ts";
import { IPagination } from "@/lib/types.ts";
import { resolveThread } from "@/features/resolve-comment/api/resolve-comment-api";
import {
  ResolveThreadRequest,
  ResolvedCommentResponse,
} from "@/features/resolve-comment/types";

/**
 * Optimistic updates are written onto the shared page-comments infinite cache so
 * the existing panel repartitions (open <-> resolved) and its count badges move
 * immediately (spec §2, §7). The key intentionally mirrors the comment feature's
 * cache key so both features read one cache.
 */
export const resolveCommentsCacheKey = (pageId: string) => ["comments", pageId];

type CommentInfiniteCache = InfiniteData<IPagination<ResolvedCommentResponse>>;

interface ResolveMutationContext {
  previous?: CommentInfiniteCache;
}

function patchComment(
  cache: CommentInfiniteCache | undefined,
  commentId: string,
  patch: Partial<ResolvedCommentResponse>,
): CommentInfiniteCache | undefined {
  if (!cache) return cache;
  return {
    ...cache,
    pages: cache.pages.map((page) => ({
      ...page,
      items: page.items.map((c) =>
        c.id === commentId ? { ...c, ...patch } : c,
      ),
    })),
  };
}

/**
 * Wraps `POST /comments/resolve` with optimistic cache mutation, authoritative
 * reconciliation on success, rollback on failure, and success/error toasts
 * (spec §2 steps 2-6). Body-mark and decision-tag side effects are orchestrated
 * one layer up in `useThreadResolution`, keeping this hook purely about data.
 */
export function useResolveCommentMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const currentUser = useAtomValue(currentUserAtom);

  return useMutation<
    ResolvedCommentResponse,
    Error,
    ResolveThreadRequest,
    ResolveMutationContext
  >({
    mutationFn: (data) => resolveThread(data),

    onMutate: async (vars) => {
      const key = resolveCommentsCacheKey(vars.pageId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CommentInfiniteCache>(key);

      const actor = currentUser?.user;
      const optimistic: Partial<ResolvedCommentResponse> = vars.resolved
        ? {
            // placeholder values, overwritten by authoritative server values on success
            resolvedAt: new Date(),
            resolvedById: actor?.id ?? null,
            resolvedBy: actor
              ? { id: actor.id, name: actor.name, avatarUrl: actor.avatarUrl }
              : null,
          }
        : { resolvedAt: null, resolvedById: null, resolvedBy: null };

      queryClient.setQueryData<CommentInfiniteCache>(key, (old) =>
        patchComment(old, vars.commentId, optimistic),
      );

      return { previous };
    },

    onError: (_err, vars, context) => {
      // restore the exact prior cache, including grouping (spec §7)
      if (context?.previous) {
        queryClient.setQueryData(
          resolveCommentsCacheKey(vars.pageId),
          context.previous,
        );
      }
      notifications.show({
        message: t("Failed to resolve comment"),
        color: "red",
      });
    },

    onSuccess: (serverComment, vars) => {
      // reconcile placeholders with authoritative resolution fields
      queryClient.setQueryData<CommentInfiniteCache>(
        resolveCommentsCacheKey(vars.pageId),
        (old) => patchComment(old, vars.commentId, serverComment),
      );
      notifications.show({
        message: vars.resolved
          ? t("Comment resolved successfully")
          : t("Comment re-opened successfully"),
      });
    },
  });
}
