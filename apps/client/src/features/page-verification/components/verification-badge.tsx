import { useState } from "react";
import { ActionIcon, Button, Tooltip } from "@mantine/core";
import {
  IconRosetteDiscountCheckFilled,
  IconShieldCheck,
  IconShieldLock,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useVerificationInfo } from "@/features/page-verification/queries/page-verification-query";
import { useVerificationFeature } from "@/features/page-verification/hooks/use-verification-feature";
import { getStatusMeta } from "@/features/page-verification/utils/status-meta";
import { formatLongDate } from "@/features/page-verification/utils/list-format";
import { VerificationModal } from "@/features/page-verification/components/verification-modal";

interface VerificationBadgeProps {
  pageId: string;
  /** Whether the current viewer can edit the page (drives read-only hiding). */
  editable: boolean;
  /** Live feature/license flag — injected by the integration layer. */
  isLicensed?: boolean;
  /** The page's last-modified time, used for the drift banner in the modal. */
  pageUpdatedAt?: string | Date | null;
}

/**
 * The page-header verification indicator. Renders (or hides) per the state
 * matrix in the spec and opens the single verification modal on click.
 */
export function VerificationBadge({
  pageId,
  editable,
  isLicensed,
  pageUpdatedAt,
}: VerificationBadgeProps) {
  const { t } = useTranslation();
  const { isLicensed: licensed, upgradeHint } =
    useVerificationFeature(isLicensed);
  const [opened, setOpened] = useState(false);

  const { data: info, isLoading } = useVerificationInfo(pageId, licensed);

  // Unlicensed: locked control for editors, nothing for read-only viewers.
  if (!licensed) {
    if (!editable) return null;
    return (
      <Tooltip
        label={`${t("Turn on verification")} — ${upgradeHint}`}
        withArrow
        multiline
      >
        <ActionIcon variant="subtle" color="gray" aria-label={t("Page verification")}>
          <IconShieldLock size={18} />
        </ActionIcon>
      </Tooltip>
    );
  }

  // Loading, or missing info: render nothing until we know the state.
  if (isLoading || !info) return null;

  const status = info.status;

  // No verification yet.
  if (status === "none") {
    if (!editable) return null;
    return (
      <>
        <Tooltip label={t("Configure verification")} withArrow>
          <ActionIcon
            variant="subtle"
            color="gray"
            onClick={() => setOpened(true)}
            aria-label={t("Configure verification")}
          >
            <IconShieldCheck size={18} />
          </ActionIcon>
        </Tooltip>
        <VerificationModal
          pageId={pageId}
          opened={opened}
          onClose={() => setOpened(false)}
          pageUpdatedAt={pageUpdatedAt}
        />
      </>
    );
  }

  // Configured: filled indicator with label, color, and a stateful tooltip.
  const meta = getStatusMeta(status);
  const tooltip =
    status === "verified" && info.expiresAt
      ? t("Trusted through {{date}}", { date: formatLongDate(info.expiresAt) })
      : t(meta.labelKey);

  return (
    <>
      <Tooltip label={tooltip} withArrow>
        <Button
          size="compact-sm"
          variant="light"
          color={meta.header}
          leftSection={<IconRosetteDiscountCheckFilled size={16} />}
          onClick={() => setOpened(true)}
        >
          {t(meta.labelKey)}
        </Button>
      </Tooltip>
      <VerificationModal
        pageId={pageId}
        opened={opened}
        onClose={() => setOpened(false)}
        pageUpdatedAt={pageUpdatedAt}
      />
    </>
  );
}
