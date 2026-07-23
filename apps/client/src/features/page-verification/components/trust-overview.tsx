import { useMemo } from "react";
import { Group, Paper, SimpleGrid, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { VerificationListItem } from "@/features/page-verification/types";
import {
  bucketListItem,
  TrustBucket,
} from "@/features/page-verification/utils/freshness";

interface TrustOverviewProps {
  items: VerificationListItem[];
}

const TILES: { bucket: TrustBucket; labelKey: string; color: string }[] = [
  { bucket: "fresh", labelKey: "Up to date", color: "teal" },
  { bucket: "expiring-soon", labelKey: "Due soon", color: "orange" },
  { bucket: "stale", labelKey: "Needs attention", color: "red" },
  { bucket: "in-progress", labelKey: "Underway", color: "blue" },
];

/**
 * Our differentiation: a client-side "Trust dashboard" summarising the tracked
 * pages by freshness bucket (fresh / expiring soon / needs review / in
 * progress). Generalises Guru's freshness clock across the whole workspace so
 * gardening is visible at a glance — computed entirely from the list rows.
 */
export function TrustOverview({ items }: TrustOverviewProps) {
  const { t } = useTranslation();

  const counts = useMemo(() => {
    const acc: Record<TrustBucket, number> = {
      fresh: 0,
      "expiring-soon": 0,
      stale: 0,
      "edited-since": 0,
      "in-progress": 0,
      obsolete: 0,
      none: 0,
    };
    for (const item of items) acc[bucketListItem(item)] += 1;
    return acc;
  }, [items]);

  return (
    <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
      {TILES.map((tile) => (
        <Paper key={tile.bucket} withBorder p="sm" radius="md">
          <Group justify="space-between">
            <Text size="xl" fw={700} c={tile.color}>
              {counts[tile.bucket]}
            </Text>
          </Group>
          <Text size="xs" c="dimmed">
            {t(tile.labelKey)}
          </Text>
        </Paper>
      ))}
    </SimpleGrid>
  );
}
