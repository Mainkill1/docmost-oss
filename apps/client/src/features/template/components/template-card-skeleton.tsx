import { Card, Group, Skeleton, Stack } from "@mantine/core";

/** Placeholder card shown while the gallery grid loads (§2.1). */
export function TemplateCardSkeleton() {
  return (
    <Card withBorder radius="md" padding="md">
      <Stack gap="sm">
        <Group gap="sm" wrap="nowrap">
          <Skeleton height={28} width={28} radius="sm" />
          <Skeleton height={16} width="60%" />
        </Group>
        <Skeleton height={12} width="40%" />
        <Group justify="space-between" mt="xs">
          <Skeleton height={18} width={64} radius="sm" />
          <Skeleton height={28} width={56} radius="sm" />
        </Group>
      </Stack>
    </Card>
  );
}
