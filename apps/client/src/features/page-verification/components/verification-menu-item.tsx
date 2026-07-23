import { useState } from "react";
import { Menu, Tooltip } from "@mantine/core";
import { IconShieldCheck } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useVerificationInfo } from "@/features/page-verification/queries/page-verification-query";
import { useVerificationFeature } from "@/features/page-verification/hooks/use-verification-feature";
import { VerificationModal } from "@/features/page-verification/components/verification-modal";

interface VerificationMenuItemProps {
  pageId: string;
  isLicensed?: boolean;
  pageUpdatedAt?: string | Date | null;
}

/**
 * The page action-menu entry. Renders a `Menu.Item` labelled "Add verification"
 * (no record) or "Edit verification" (record exists); disabled with an upgrade
 * tooltip when the feature is unlicensed. Owns its own modal instance so it can
 * be dropped into any page menu without extra wiring.
 */
export function VerificationMenuItem({
  pageId,
  isLicensed,
  pageUpdatedAt,
}: VerificationMenuItemProps) {
  const { t } = useTranslation();
  const { isLicensed: licensed, upgradeHint } =
    useVerificationFeature(isLicensed);
  const [opened, setOpened] = useState(false);

  const { data: info } = useVerificationInfo(pageId, licensed);
  const hasRecord = !!info && info.status !== "none";
  const label = hasRecord
    ? t("Manage verification")
    : t("Turn on verification");

  if (!licensed) {
    return (
      <Tooltip
        label={`${label} — ${upgradeHint}`}
        withArrow
        position="left"
        multiline
      >
        <Menu.Item
          leftSection={<IconShieldCheck size={16} />}
          disabled
          data-disabled
          onClick={(e) => e.preventDefault()}
        >
          {label}
        </Menu.Item>
      </Tooltip>
    );
  }

  return (
    <>
      <Menu.Item
        leftSection={<IconShieldCheck size={16} />}
        onClick={() => setOpened(true)}
        closeMenuOnClick
      >
        {label}
      </Menu.Item>
      <VerificationModal
        pageId={pageId}
        opened={opened}
        onClose={() => setOpened(false)}
        pageUpdatedAt={pageUpdatedAt}
      />
    </>
  );
}
