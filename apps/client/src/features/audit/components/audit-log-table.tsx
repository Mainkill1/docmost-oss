import { Table } from "@mantine/core";
import { useTranslation } from "react-i18next";
import NoTableResults from "@/components/common/no-table-results.tsx";
import { IAuditLog } from "@/features/audit/types.ts";
import {
  AuditLogRow,
  AuditSkeletonRow,
} from "@/features/audit/components/audit-log-row.tsx";

interface AuditLogTableProps {
  items: IAuditLog[];
  isLoading: boolean;
}

const SKELETON_ROWS = 8;

/**
 * Four-column log table (spec §2.7). Scrolls horizontally within its own
 * container below ~700px so the page itself never scrolls sideways.
 */
export function AuditLogTable({ items, isLoading }: AuditLogTableProps) {
  const { t } = useTranslation();

  return (
    <Table.ScrollContainer minWidth={700}>
      <Table highlightOnHover verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t("Performed by")}</Table.Th>
            <Table.Th>{t("Action")}</Table.Th>
            <Table.Th>{t("Target")}</Table.Th>
            <Table.Th>{t("When")}</Table.Th>
          </Table.Tr>
        </Table.Thead>

        <Table.Tbody>
          {isLoading ? (
            Array.from({ length: SKELETON_ROWS }).map((_, i) => (
              <AuditSkeletonRow key={i} />
            ))
          ) : items.length > 0 ? (
            items.map((entry) => <AuditLogRow key={entry.id} entry={entry} />)
          ) : (
            <NoTableResults colSpan={4} />
          )}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
