import { Stack, Text, ThemeIcon } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

/**
 * Shown on the Access tab when the page-permissions capability is absent.
 * Replaces all controls with an explanatory enterprise-feature message.
 */
export function PermissionUpsell() {
  const { t } = useTranslation();

  return (
    <Stack align="center" gap="xs" py="lg" px="md">
      <ThemeIcon variant="light" size="lg" radius="xl" color="gray">
        <IconLock size={18} />
      </ThemeIcon>
      <Text fw={500}>{t("Per-page access control")}</Text>
      <Text size="sm" c="dimmed" ta="center">
        {t(
          "Locking a page down to chosen people and groups comes with the enterprise plan. Upgrade to control access page by page.",
        )}
      </Text>
    </Stack>
  );
}
