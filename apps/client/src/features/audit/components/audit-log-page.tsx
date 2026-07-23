import { useCallback, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import Paginate from "@/components/common/paginate.tsx";
import { getAppName } from "@/lib/config.ts";
import useUserRole from "@/hooks/use-user-role.tsx";
import { useCursorPaginate } from "@/hooks/use-cursor-paginate.tsx";
import { IAuditFacetFilter, IAuditListParams } from "@/features/audit/types.ts";
import { useAuditLogsQuery } from "@/features/audit/queries/use-audit-queries.ts";
import { AuditToolbar } from "@/features/audit/components/audit-toolbar.tsx";
import { AuditLogTable } from "@/features/audit/components/audit-log-table.tsx";

/**
 * Owner-only audit-log screen mounted at /settings/audit (spec §2).
 *
 * Holds the facet-filter and cursor state, derives the list params, and wires
 * the toolbar, table, and pagination together. Changing any facet resets the
 * cursor to the first page (spec §2.11) to avoid stale cursors.
 */
export default function AuditLogPage() {
  const { t } = useTranslation();
  const { isOwner } = useUserRole();

  const [filter, setFilter] = useState<IAuditFacetFilter>({});
  const { cursor, goNext, goPrev, resetCursor } = useCursorPaginate();

  const params: IAuditListParams = useMemo(
    () => ({ ...filter, cursor }),
    [filter, cursor],
  );

  const { data, isLoading } = useAuditLogsQuery(params);

  const handleFilterChange = useCallback(
    (patch: Partial<IAuditFacetFilter>) => {
      setFilter((prev) => ({ ...prev, ...patch }));
      resetCursor();
    },
    [resetCursor],
  );

  // Client-side short-circuit in addition to the server's 403 (spec §2.3).
  if (!isOwner) {
    return null;
  }

  const items = data?.items ?? [];

  return (
    <>
      <Helmet>
        <title>
          {t("Audit trail")} - {getAppName()}
        </title>
      </Helmet>

      <SettingsTitle title={t("Audit trail")} />

      <AuditToolbar filter={filter} onFilterChange={handleFilterChange} />

      <AuditLogTable items={items} isLoading={isLoading} />

      {items.length > 0 && (
        <Paginate
          hasPrevPage={data?.meta?.hasPrevPage ?? false}
          hasNextPage={data?.meta?.hasNextPage ?? false}
          onNext={() => goNext(data?.meta?.nextCursor)}
          onPrev={goPrev}
        />
      )}
    </>
  );
}
