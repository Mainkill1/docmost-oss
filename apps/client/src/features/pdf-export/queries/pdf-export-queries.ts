import {
  useMutation,
  useQuery,
  UseQueryResult,
} from "@tanstack/react-query";
import {
  fetchPdfRenderContent,
  getPdfExportTask,
  requestPdfExport,
} from "@/features/pdf-export/api/pdf-export-service.ts";
import {
  IPdfExportRequest,
  IPdfExportTask,
  IPdfRenderContent,
  isPdfExportSettled,
  PDF_EXPORT_KEYS,
} from "@/features/pdf-export/types.ts";

/**
 * Loads a page's title + body for the isolated render route (spec §2a).
 *
 * Kept deliberately un-retried and non-refetching: the headless renderer loads
 * this route exactly once with a ~60s render token, so a background refetch or
 * a retry storm would be pointless (and could outlive the token). The route
 * stays blank until this resolves so nothing is captured early (spec §7).
 */
export function usePdfRenderQuery(
  pageId?: string,
  token?: string,
): UseQueryResult<IPdfRenderContent, Error> {
  return useQuery({
    queryKey: PDF_EXPORT_KEYS.render(pageId),
    queryFn: () => fetchPdfRenderContent({ pageId: pageId!, token: token! }),
    enabled: Boolean(pageId && token),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * Triggers an async server-rendered export (spec §2 / §3.2) and hands back the
 * file-task to poll. Entitlement gating is the caller's responsibility — the
 * mutation itself is capability-agnostic (see the modal / menu item, which only
 * enable the action when the workspace holds the `export:pdf` capability).
 */
export function useRequestPdfExportMutation() {
  return useMutation<IPdfExportTask, Error, IPdfExportRequest>({
    mutationFn: (input) => requestPdfExport(input),
  });
}

/**
 * Polls an export's file-task until it settles (success/failed), then stops.
 *
 * The polling interval backs off to `false` once the task is terminal so we
 * don't hammer the server after completion; completion/failure is surfaced to
 * the UI via the task's `status` + `errorMessage` (spec §2, §7).
 */
export function usePdfExportTaskQuery(
  fileTaskId?: string,
): UseQueryResult<IPdfExportTask, Error> {
  return useQuery({
    queryKey: PDF_EXPORT_KEYS.task(fileTaskId),
    queryFn: () => getPdfExportTask(fileTaskId!),
    enabled: Boolean(fileTaskId),
    refetchInterval: (query) =>
      isPdfExportSettled(query.state.data) ? false : 2000,
    retry: false,
  });
}
