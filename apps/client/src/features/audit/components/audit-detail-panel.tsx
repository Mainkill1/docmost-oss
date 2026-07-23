import { SimpleGrid, Stack, Text } from "@mantine/core";
import { IconArrowRight } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { IAuditLog } from "@/features/audit/types.ts";
import { computeChangeEntries } from "@/features/audit/utils/audit-entry.ts";
import { formatAuditValue } from "@/features/audit/utils/format-value.ts";

interface AuditDetailPanelProps {
  entry: IAuditLog;
}

/**
 * Expanded-row detail (spec §2.8). Two optional side-by-side sections:
 * a before→after change diff and a metadata key/value list. Each section is
 * omitted when empty.
 */
export function AuditDetailPanel({ entry }: AuditDetailPanelProps) {
  const { t } = useTranslation();

  const changes = computeChangeEntries(entry.changes);
  const metadata = entry.metadata ? Object.entries(entry.metadata) : [];

  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" p="xs">
      {changes.length > 0 && (
        <div>
          <Text fw={600} size="sm" mb="xs">
            {t("Field changes")}
          </Text>
          <Stack gap={4}>
            {changes.map((c) => (
              <Text key={c.key} size="xs" component="div">
                <Text span fw={500}>
                  {c.key}:
                </Text>{" "}
                {c.hasBefore && (
                  <Text span c="dimmed">
                    {formatAuditValue(c.before)}
                  </Text>
                )}
                {c.hasBefore && c.hasAfter && (
                  <IconArrowRight
                    size={12}
                    style={{ verticalAlign: "middle", margin: "0 4px" }}
                  />
                )}
                {c.hasAfter && <Text span>{formatAuditValue(c.after)}</Text>}
              </Text>
            ))}
          </Stack>
        </div>
      )}

      {metadata.length > 0 && (
        <div>
          <Text fw={600} size="sm" mb="xs">
            {t("Additional details")}
          </Text>
          <Stack gap={4}>
            {metadata.map(([key, value]) => (
              <Text key={key} size="xs" component="div">
                <Text span fw={500}>
                  {key}:
                </Text>{" "}
                {formatAuditValue(value)}
              </Text>
            ))}
          </Stack>
        </div>
      )}
    </SimpleGrid>
  );
}
