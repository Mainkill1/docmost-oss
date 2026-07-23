import React, { useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Divider,
  Group,
  Loader,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconAlertTriangle,
  IconDownload,
  IconPrinter,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_PDF_EXPORT_OPTIONS,
  IPdfExportOptions,
  PDF_EXPORT_FAILED,
  PDF_EXPORT_SUCCESS,
  PdfExportScope,
  PdfExportTheme,
  PdfPageSize,
} from "@/features/pdf-export/types.ts";
import { PDF_THEME_LIST } from "@/features/pdf-export/print/pdf-print-themes.ts";
import { useThemedPrint } from "@/features/pdf-export/print/use-themed-print.ts";
import {
  usePdfExportTaskQuery,
  useRequestPdfExportMutation,
} from "@/features/pdf-export/queries/pdf-export-queries.ts";
import { downloadPdfExport } from "@/features/pdf-export/api/pdf-export-service.ts";

export interface PdfExportModalProps {
  pageId: string;
  pageTitle?: string;
  /**
   * Retained for call-site compatibility but ignored — this OSS fork ships PDF
   * export un-gated, so the server-rendered path is always available (the
   * client print path always was).
   */
  entitled?: boolean;
  opened: boolean;
  onClose: () => void;
}

/**
 * PDF export surface. Two paths sit side by side (spec §1):
 *  - "Print" — always available, uses the browser print pipeline, now driven by
 *    our theme presets + optional footer stamp (our differentiation).
 *  - "Export" — the entitlement-gated, server-rendered async job that returns a
 *    downloadable, browser-independent file.
 *
 * Both read the same options block, so a print and a server export of the same
 * page share one look ("one renderer, identical output" — synthesis §3).
 */
export default function PdfExportModal({
  pageId,
  pageTitle,
  opened,
  onClose,
}: PdfExportModalProps) {
  const { t } = useTranslation();
  const themedPrint = useThemedPrint();
  // Un-gated in this fork: the server-rendered export path is always available.
  const entitled = true;

  const [options, setOptions] = useState<IPdfExportOptions>(
    DEFAULT_PDF_EXPORT_OPTIONS,
  );
  const [fileTaskId, setFileTaskId] = useState<string | undefined>();

  const requestExport = useRequestPdfExportMutation();
  const { data: task } = usePdfExportTaskQuery(fileTaskId);

  // Reset transient job state whenever the modal is (re)opened.
  useEffect(() => {
    if (opened) {
      setFileTaskId(undefined);
      requestExport.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  const setOption = <K extends keyof IPdfExportOptions>(
    key: K,
    value: IPdfExportOptions[K],
  ) => setOptions((prev) => ({ ...prev, [key]: value }));

  const handlePrint = () => {
    onClose();
    themedPrint(options, pageTitle);
  };

  const handleExport = () => {
    if (!entitled) return;
    requestExport.mutate(
      { pageId, options },
      { onSuccess: (created) => setFileTaskId(created.id) },
    );
  };

  const isRunning =
    requestExport.isPending ||
    (Boolean(fileTaskId) &&
      task?.status !== PDF_EXPORT_SUCCESS &&
      task?.status !== PDF_EXPORT_FAILED);
  const succeeded = task?.status === PDF_EXPORT_SUCCESS;
  const failed = task?.status === PDF_EXPORT_FAILED;

  return (
    <Modal opened={opened} onClose={onClose} title={t("Export to PDF")} size="md">
      <Stack gap="md">
        <Select
          label={t("Theme")}
          description={t("Curated print styling — no CSS required")}
          value={options.theme}
          onChange={(v) => v && setOption("theme", v as PdfExportTheme)}
          allowDeselect={false}
          data={PDF_THEME_LIST.map((preset) => ({
            value: preset.id,
            label: t(preset.labelKey),
          }))}
        />

        <div>
          <Text size="sm" fw={500} mb={4}>
            {t("Paper size")}
          </Text>
          <SegmentedControl
            fullWidth
            value={options.pageSize}
            onChange={(v) => setOption("pageSize", v as PdfPageSize)}
            data={[
              { label: "A4", value: "a4" },
              { label: "Letter", value: "letter" },
            ]}
          />
        </div>

        <div>
          <Text size="sm" fw={500} mb={4}>
            {t("Scope")}
          </Text>
          <SegmentedControl
            fullWidth
            value={options.scope}
            onChange={(v) => setOption("scope", v as PdfExportScope)}
            data={[
              { label: t("This page"), value: "page" },
              // TODO(cleanroom): sub-tree and whole-space scopes (synthesis
              // §3.b.1) need the server to render + assemble multiple pages
              // through the same pipeline. Disabled until that lands.
              { label: t("Sub-tree"), value: "subtree", disabled: true },
              { label: t("Space"), value: "space", disabled: true },
            ]}
          />
        </div>

        <Switch
          label={t("Cover page")}
          checked={options.coverPage}
          onChange={(e) => setOption("coverPage", e.currentTarget.checked)}
        />
        <Switch
          label={t("Footer stamp (source URL + timestamp)")}
          checked={options.footerStamp}
          onChange={(e) => setOption("footerStamp", e.currentTarget.checked)}
        />

        {failed && (
          <Alert
            color="red"
            icon={<IconAlertTriangle size={16} />}
            title={t("Export failed")}
          >
            {task?.errorMessage || t("The export could not be completed.")}
          </Alert>
        )}

        <Divider />

        <Group justify="space-between">
          <Button
            variant="default"
            leftSection={<IconPrinter size={16} />}
            onClick={handlePrint}
          >
            {t("Print")}
          </Button>

          {succeeded ? (
            <Button
              color="green"
              leftSection={<IconDownload size={16} />}
              disabled={!task?.downloadToken}
              onClick={() =>
                task?.downloadToken && downloadPdfExport(task.downloadToken)
              }
            >
              {t("Download PDF")}
            </Button>
          ) : (
            <Tooltip
              label={t("Requires the PDF export capability")}
              disabled={entitled}
              withArrow
            >
              <Button
                onClick={handleExport}
                disabled={!entitled || isRunning}
                leftSection={isRunning ? <Loader size={14} /> : undefined}
                rightSection={
                  !entitled ? (
                    <Badge size="xs" variant="light" color="yellow">
                      {t("Enterprise")}
                    </Badge>
                  ) : undefined
                }
              >
                {isRunning ? t("Exporting…") : t("Export PDF")}
              </Button>
            </Tooltip>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
