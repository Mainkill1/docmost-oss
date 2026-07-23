import { useMemo } from "react";
import { Select } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  FILTER_GROUPS,
  getEventLabel,
} from "@/features/audit/data/audit-events.ts";

interface AuditEventFilterProps {
  value?: string;
  onChange: (event: string | undefined) => void;
}

/**
 * Grouped, clearable, searchable event-type Select (spec §2.4). Options come from
 * the curated FILTER_GROUPS; both group headers and event labels are translated.
 */
export function AuditEventFilter({ value, onChange }: AuditEventFilterProps) {
  const { t } = useTranslation();

  const data = useMemo(
    () =>
      FILTER_GROUPS.map((g) => ({
        group: t(g.group),
        items: g.events.map((event) => ({
          value: event,
          label: t(getEventLabel(event)),
        })),
      })),
    [t],
  );

  return (
    <Select
      placeholder={t("Narrow by action")}
      data={data}
      value={value ?? null}
      onChange={(next) => onChange(next ?? undefined)}
      clearable
      searchable
      w={220}
      comboboxProps={{ withinPortal: true }}
    />
  );
}
