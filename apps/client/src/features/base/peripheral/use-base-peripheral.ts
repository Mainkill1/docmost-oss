import { useMutation } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { queryClient } from "@/main.tsx";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  exportBaseCsv,
  convertBase,
  createBase,
} from "@/features/base/services/base-api";
import { baseKeys } from "@/features/base/queries/base-query-keys";
import type { IBase } from "@/features/base/types/base.types";
import { buildBaseUrl } from "./base-nav";

/**
 * Bases — peripheral action hooks (Work Unit J).
 *
 * These wrap the base-level, non-CRUD endpoints (export-csv, convert, create)
 * that the grid/kanban units don't own. Each surfaces loading state for the
 * calling control and reports failures the same way as the core mutation hooks
 * (notification + `getApiErrorMessage`). They deliberately reuse the already
 * typed `base-api` service calls — no request reshaping here.
 */

/** Invalidate the space sidebar tree so a just-created/converted base picks up
 *  its `is_base` flag (distinct icon + `/base/:id` navigation) without a reload. */
function invalidateSpaceTree(spaceId?: string) {
  if (spaceId) {
    queryClient.invalidateQueries({
      queryKey: ["root-sidebar-pages", spaceId],
    });
  }
  // Sub-tree lists are keyed per parent; invalidate the family broadly.
  queryClient.invalidateQueries({ queryKey: ["sidebar-pages"] });
}

/**
 * POST `/bases/export-csv` and trigger a browser download. The service layer
 * already reads the `content-disposition` filename and hands the blob to
 * `saveAs`, so this hook only owns loading/error state.
 */
export function useExportBaseCsvMutation() {
  const { t } = useTranslation();
  return useMutation<void, Error, { pageId: string }>({
    mutationFn: ({ pageId }) => exportBaseCsv({ pageId }),
    onError: (err) =>
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to export CSV")),
        color: "red",
      }),
  });
}

/**
 * POST `/bases/convert` to turn an existing page into a base in place, then
 * navigate to the base route. Seeds the base-info cache with the server result
 * and refreshes the space tree so the page flips to its base icon.
 */
export function useConvertToBaseMutation() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return useMutation<
    IBase,
    Error,
    { pageId: string; template?: "kanban" }
  >({
    mutationFn: ({ pageId, template }) => convertBase({ pageId, template }),
    onSuccess: (base) => {
      queryClient.setQueryData(baseKeys.info(base.pageId), base);
      invalidateSpaceTree(base.spaceId);
      notifications.show({ message: t("Page converted to base") });
      navigate(buildBaseUrl(base.pageId));
    },
    onError: (err) =>
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to convert page to base")),
        color: "red",
      }),
  });
}

/**
 * POST `/bases/create` for a top-level base in a space (optionally from a
 * starter template), then navigate to it. Unlike the base-embed insert — which
 * creates a base as a child of the host page — this creates a standalone base
 * page, so the space tree is refreshed to reveal it.
 */
export function useCreateBaseInSpaceMutation(spaceId: string) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return useMutation<
    { id: string },
    Error,
    { name?: string; template?: "kanban" } | undefined
  >({
    mutationFn: (vars) =>
      createBase({
        spaceId,
        ...(vars?.name ? { name: vars.name } : {}),
        ...(vars?.template ? { template: vars.template } : {}),
      }),
    onSuccess: ({ id }) => {
      invalidateSpaceTree(spaceId);
      navigate(buildBaseUrl(id));
    },
    onError: (err) =>
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to create base")),
        color: "red",
      }),
  });
}
