import {
  useMutation,
  useQuery,
  UseQueryResult,
  keepPreviousData,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { queryClient } from "@/main.tsx";
import { getApiErrorMessage } from "@/lib/api-error.ts";
import { IPagination } from "@/lib/types.ts";
import {
  getAuditLogs,
  getAuditRetention,
  updateAuditRetention,
} from "@/features/audit/api/audit-service.ts";
import {
  IAuditListParams,
  IAuditLog,
  IAuditRetention,
} from "@/features/audit/types.ts";

export const auditKeys = {
  all: ["audit"] as const,
  list: (params: IAuditListParams) => ["audit", "list", params] as const,
  retention: ["audit", "retention"] as const,
};

/**
 * List query. Keeps previous data across cursor changes so the table doesn't
 * flash empty while the next page loads (spec §6, smooth pagination).
 */
export function useAuditLogsQuery(
  params: IAuditListParams,
): UseQueryResult<IPagination<IAuditLog>, Error> {
  return useQuery({
    queryKey: auditKeys.list(params),
    queryFn: () => getAuditLogs(params),
    placeholderData: keepPreviousData,
  });
}

export function useAuditRetentionQuery(): UseQueryResult<
  IAuditRetention,
  Error
> {
  return useQuery({
    queryKey: auditKeys.retention,
    queryFn: getAuditRetention,
  });
}

/**
 * Retention update. Invalidates the retention query and toasts success/error
 * (spec §2.5). Takes a resolved day count; the caller does the amount→days math.
 */
export function useUpdateAuditRetentionMutation() {
  const { t } = useTranslation();

  return useMutation<IAuditRetention, Error, number>({
    mutationFn: (auditRetentionDays) =>
      updateAuditRetention({ auditRetentionDays }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: auditKeys.retention });
      notifications.show({ message: t("Retention window saved") });
    },
    onError: (error) => {
      notifications.show({
        message: getApiErrorMessage(error, t("Couldn't save the retention window")),
        color: "red",
      });
    },
  });
}
