import { Group, Progress, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { PageVerificationInfo } from "@/features/page-verification/types";
import {
  computeFreshness,
  EXPIRING_SOON_RATIO,
} from "@/features/page-verification/utils/freshness";

interface FreshnessMeterProps {
  info: Pick<PageVerificationInfo, "verifiedAt" | "expiresAt" | "status">;
}

/**
 * Our differentiation: a visible "trust clock". Generalises Guru's freshness
 * interval into a meter that shows how much of the verification window has
 * elapsed and how long remains. Renders nothing for indefinite schedules.
 */
export function FreshnessMeter({ info }: FreshnessMeterProps) {
  const { t } = useTranslation();
  const { elapsedRatio, daysRemaining, isExpired } = computeFreshness(info);

  if (elapsedRatio === null || daysRemaining === null) return null;

  const color = isExpired
    ? "red"
    : elapsedRatio >= EXPIRING_SOON_RATIO
      ? "orange"
      : "teal";

  const remainingText = isExpired
    ? t("Lapsed {{count}} days ago", { count: Math.abs(daysRemaining) })
    : t("{{count}} days to go", { count: daysRemaining });

  return (
    <Stack gap={4}>
      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {t("Trust window")}
        </Text>
        <Text size="xs" c={color} fw={500}>
          {remainingText}
        </Text>
      </Group>
      <Progress value={Math.round(elapsedRatio * 100)} color={color} size="sm" />
    </Stack>
  );
}
