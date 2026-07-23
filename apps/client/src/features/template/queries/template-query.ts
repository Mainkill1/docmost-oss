import {
  InfiniteData,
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
  createTemplate,
  deleteTemplate,
  getTemplate,
  listTemplates,
  updateTemplate,
  useTemplateToCreatePage,
} from "@/features/template/services/template-service.ts";
import {
  ICreateTemplateInput,
  IDeleteTemplateInput,
  ITemplate,
  ITemplateList,
  IUpdateTemplateInput,
  IUseTemplateInput,
} from "@/features/template/types/template.types.ts";

const TEMPLATES_LIMIT = 30;

/** Root of every list cache key; a single spaceId+query slice hangs off it. */
export const TEMPLATE_LIST_KEY = ["templates"] as const;
export const templateListKey = (spaceId?: string, query?: string) =>
  [...TEMPLATE_LIST_KEY, spaceId ?? "all", query ?? ""] as const;
export const templateInfoKey = (templateId: string) =>
  ["template", templateId] as const;

/**
 * Cursor-paginated gallery feed (§2.1). One infinite query per space+query
 * slice so switching the space filter or search term is a distinct cache
 * entry rather than a churn of the same one.
 */
export function useTemplatesQuery(spaceId?: string, query?: string) {
  return useInfiniteQuery({
    queryKey: templateListKey(spaceId, query),
    queryFn: ({ pageParam }) =>
      listTemplates({
        spaceId,
        query: query || undefined,
        cursor: pageParam,
        limit: TEMPLATES_LIMIT,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage
        ? (lastPage.meta.nextCursor ?? undefined)
        : undefined,
    placeholderData: keepPreviousData,
  });
}

/** Full record for preview/editor hydration (§2.2, §2.4). */
export function useTemplateQuery(
  templateId: string | undefined,
): UseQueryResult<ITemplate, Error> {
  return useQuery({
    queryKey: templateInfoKey(templateId ?? ""),
    queryFn: () => getTemplate({ templateId: templateId as string }),
    enabled: !!templateId,
  });
}

// --- cache helpers ---------------------------------------------------------

type ListCache = InfiniteData<ITemplateList> | undefined;

/** Apply a transform to the first page of every cached list slice. */
function mutateAllListCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  transform: (items: ITemplate[]) => ITemplate[],
) {
  queryClient.setQueriesData<ListCache>(
    { queryKey: TEMPLATE_LIST_KEY },
    (cache) => {
      if (!cache) return cache;
      return {
        ...cache,
        pages: cache.pages.map((page, i) =>
          i === 0 ? { ...page, items: transform(page.items) } : page,
        ),
      };
    },
  );
}

/** Replace a template wherever it appears across all cached list pages. */
function replaceInListCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  next: ITemplate,
) {
  queryClient.setQueriesData<ListCache>(
    { queryKey: TEMPLATE_LIST_KEY },
    (cache) => {
      if (!cache) return cache;
      return {
        ...cache,
        pages: cache.pages.map((page) => ({
          ...page,
          items: page.items.map((it) =>
            it.id === next.id ? { ...it, ...next } : it,
          ),
        })),
      };
    },
  );
}

// --- mutations -------------------------------------------------------------

// TODO(cleanroom): usage analytics for garbage-collection (uses count, last
// used) needs server aggregation the spec's endpoints don't expose. Until then
// the gallery approximates "dead template" detection client-side via
// updatedAt (see isTemplateStale). The `/use` mutation is the natural place to
// optimistically bump a per-template uses counter once the server records one.

/**
 * Create (§2.3). On success the new template is prepended to the cached list
 * so the gallery reflects it without a refetch, and its full record is seeded
 * into the info cache so the editor opens instantly.
 */
export function useCreateTemplateMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation<ITemplate, Error, ICreateTemplateInput>({
    mutationFn: (input) => createTemplate(input),
    onSuccess: (created) => {
      queryClient.setQueryData(templateInfoKey(created.id), created);
      mutateAllListCaches(queryClient, (items) => [created, ...items]);
      notifications.show({ message: t("Template created successfully") });
    },
    onError: (error: any) => {
      notifications.show({
        message:
          error?.response?.data?.message ?? t("Failed to create template"),
        color: "red",
      });
    },
  });
}

/**
 * Update (§2.4 autosave, scope changes). Replaces the record in both the info
 * cache and every list slice. Scope-change notifications are left to the
 * caller (the editor), which knows whether the scope actually moved.
 */
export function useUpdateTemplateMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation<ITemplate, Error, IUpdateTemplateInput>({
    mutationFn: (input) => updateTemplate(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(templateInfoKey(updated.id), updated);
      replaceInListCaches(queryClient, updated);
    },
    onError: (error: any) => {
      notifications.show({
        message:
          error?.response?.data?.message ?? t("Failed to update template"),
        color: "red",
      });
    },
  });
}

/** Delete (§2.1). Removes the card from every cached slice. */
export function useDeleteTemplateMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation<void, Error, IDeleteTemplateInput>({
    mutationFn: (input) => deleteTemplate(input),
    onSuccess: (_data, variables) => {
      queryClient.removeQueries({
        queryKey: templateInfoKey(variables.templateId),
      });
      mutateAllListCaches(queryClient, (items) =>
        items.filter((it) => it.id !== variables.templateId),
      );
      notifications.show({ message: t("Template deleted") });
    },
    onError: (error: any) => {
      notifications.show({
        message:
          error?.response?.data?.message ?? t("Failed to delete template"),
        color: "red",
      });
    },
  });
}

/**
 * Use a template to spawn a page (§2.6). Returns the created page so the
 * caller can navigate to it and insert a sidebar tree node. Tree insertion and
 * cross-client broadcast are integration concerns handled by the caller, which
 * owns the tree state — this mutation stays transport-only.
 */
export function useUseTemplateMutation() {
  const { t } = useTranslation();

  return useMutation<IPage, Error, IUseTemplateInput>({
    mutationFn: (input) => useTemplateToCreatePage(input),
    onError: (error: any) => {
      notifications.show({
        message:
          error?.response?.data?.message ??
          t("Failed to create page from template"),
        color: "red",
      });
    },
  });
}
