import { Button, Menu } from "@mantine/core";
import { IconFileTypeCsv } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useExportBaseCsvMutation } from "./use-base-peripheral";

interface BaseCsvExportButtonProps {
  /** the base's page id. */
  pageId: string;
  /**
   * Render as a `Menu.Item` (for a base page's `...` menu) instead of the
   * default compact toolbar button. Both variants call the same export action.
   */
  asMenuItem?: boolean;
}

/**
 * Bases — CSV export control (Work Unit J).
 *
 * POSTs `/bases/export-csv` and lets the service layer stream the returned CSV
 * blob to a browser download (filename from `content-disposition`). Exposed as
 * a named export so an orchestrator can drop it into the base-page toolbar or a
 * `...` menu; it owns nothing but the click + loading state.
 */
export function BaseCsvExportButton({
  pageId,
  asMenuItem = false,
}: BaseCsvExportButtonProps) {
  const { t } = useTranslation();
  const exportCsv = useExportBaseCsvMutation();

  const handleExport = () => exportCsv.mutate({ pageId });

  if (asMenuItem) {
    return (
      <Menu.Item
        leftSection={<IconFileTypeCsv size={16} />}
        onClick={handleExport}
        disabled={exportCsv.isPending}
        closeMenuOnClick={false}
      >
        {t("Export CSV")}
      </Menu.Item>
    );
  }

  return (
    <Button
      size="compact-sm"
      variant="subtle"
      leftSection={<IconFileTypeCsv size={14} />}
      onClick={handleExport}
      loading={exportCsv.isPending}
    >
      {t("Export CSV")}
    </Button>
  );
}
