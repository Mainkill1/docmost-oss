import { Group } from "@mantine/core";
import { IAuditFacetFilter } from "@/features/audit/types.ts";
import { AuditEventFilter } from "@/features/audit/components/audit-event-filter.tsx";
import { AuditDateFacet } from "@/features/audit/components/audit-date-facet.tsx";
import { RetentionSettings } from "@/features/audit/components/retention-settings.tsx";

interface AuditToolbarProps {
  filter: IAuditFacetFilter;
  onFilterChange: (patch: Partial<IAuditFacetFilter>) => void;
}

/**
 * Toolbar row (spec §2.4): facet controls on the left, the retention gear on the
 * right. Changing any facet resets pagination — handled by the page via
 * onFilterChange.
 */
export function AuditToolbar({ filter, onFilterChange }: AuditToolbarProps) {
  return (
    <Group justify="space-between" align="flex-end" my="md" wrap="wrap">
      <Group gap="sm" align="flex-end" wrap="wrap">
        <AuditEventFilter
          value={filter.event}
          onChange={(event) => onFilterChange({ event })}
        />
        <AuditDateFacet
          startDate={filter.startDate}
          endDate={filter.endDate}
          onChange={({ startDate, endDate }) =>
            onFilterChange({ startDate, endDate })
          }
        />
      </Group>

      <RetentionSettings />
    </Group>
  );
}
