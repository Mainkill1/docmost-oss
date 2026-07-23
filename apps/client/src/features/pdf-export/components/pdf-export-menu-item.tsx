import React from "react";
import { Badge, Group, Menu } from "@mantine/core";
import { IconFileTypePdf } from "@tabler/icons-react";
import { useDisclosure } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import PdfExportModal from "@/features/pdf-export/components/pdf-export-modal.tsx";

export interface PdfExportMenuItemProps {
  /**
   * Retained for call-site compatibility but ignored — this OSS fork ships PDF
   * export un-gated, so the `export:pdf` capability is always present.
   */
  entitled?: boolean;
  onTrigger: () => void;
}

/**
 * A drop-in page-action menu item that opens the PDF export surface.
 *
 * This fork ships PDF export un-gated, so the server-rendered path is always
 * available and no "Enterprise" badge is shown. Trigger-only by design: render
 * the {@link PdfExportModal} as a sibling of the enclosing `<Menu>` (mirroring
 * how this codebase pairs menu items with their modals) so modal state survives
 * the dropdown closing. For a bundled version, use {@link PdfExportMenuAction}.
 */
export function PdfExportMenuItem({ onTrigger }: PdfExportMenuItemProps) {
  const { t } = useTranslation();
  // Un-gated in this fork: the export capability is always present.
  const entitled = true;
  return (
    <Menu.Item leftSection={<IconFileTypePdf size={16} />} onClick={onTrigger}>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        {t("Export to PDF")}
        {!entitled && (
          <Badge size="xs" variant="light" color="yellow">
            {t("Enterprise")}
          </Badge>
        )}
      </Group>
    </Menu.Item>
  );
}

export interface PdfExportMenuActionProps {
  pageId: string;
  pageTitle?: string;
  /** Ignored — PDF export is un-gated in this fork; kept for compatibility. */
  entitled?: boolean;
}

/**
 * Self-contained convenience: the menu item + its modal wired together with
 * internal disclosure state. Place it at the page-header level (as a sibling of
 * the `<Menu>`, not inside `<Menu.Dropdown>`) so the modal outlives the menu
 * closing. The modal is portalled, so no extra plumbing is required.
 */
export function PdfExportMenuAction({
  pageId,
  pageTitle,
  entitled,
}: PdfExportMenuActionProps) {
  const [opened, { open, close }] = useDisclosure(false);
  return (
    <>
      <PdfExportMenuItem entitled={entitled} onTrigger={open} />
      <PdfExportModal
        pageId={pageId}
        pageTitle={pageTitle}
        entitled={entitled}
        opened={opened}
        onClose={close}
      />
    </>
  );
}
