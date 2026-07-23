import { Badge, BadgeProps } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

/**
 * Signals the defining trait of a personal space: it is private to its owner
 * by default. Reused wherever a personal space is presented so the "yours,
 * and yours alone" framing is consistent across the app.
 */
export function PrivateSpaceBadge(props: BadgeProps) {
  const { t } = useTranslation();
  return (
    <Badge
      variant="light"
      color="gray"
      radius="sm"
      leftSection={<IconLock size={12} />}
      {...props}
    >
      {t("Private to you")}
    </Badge>
  );
}
