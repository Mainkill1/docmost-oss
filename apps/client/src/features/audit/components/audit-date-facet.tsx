import { DatePickerInput } from "@mantine/dates";
import { useTranslation } from "react-i18next";

interface AuditDateFacetProps {
  startDate?: string;
  endDate?: string;
  onChange: (range: { startDate?: string; endDate?: string }) => void;
}

/** "YYYY-MM-DD" (the Mantine date-input value shape) → an inclusive ISO bound. */
function toIsoBound(value: string | null, end: boolean): string | undefined {
  if (!value) return undefined;
  const suffix = end ? "T23:59:59.999Z" : "T00:00:00.000Z";
  return new Date(`${value}${suffix}`).toISOString();
}

/** Full ISO timestamp → the "YYYY-MM-DD" the date input expects. */
function toDateString(iso?: string): string | null {
  return iso ? iso.slice(0, 10) : null;
}

/**
 * Client-side date-range facet — a deliberate addition over a plain event-only
 * toolbar. It maps directly onto the existing `startDate`/`endDate` request
 * fields (spec §3.1), so it needs no new server support. Bounds are inclusive
 * (spec §7): start snaps to 00:00:00Z, end to 23:59:59.999Z.
 */
export function AuditDateFacet({
  startDate,
  endDate,
  onChange,
}: AuditDateFacetProps) {
  const { t } = useTranslation();

  const value: [string | null, string | null] = [
    toDateString(startDate),
    toDateString(endDate),
  ];

  return (
    <DatePickerInput
      type="range"
      clearable
      allowSingleDateInRange
      w={240}
      placeholder={t("Narrow by date range")}
      value={value}
      onChange={(range) => {
        const [start, end] = (range ?? [null, null]) as [
          string | null,
          string | null,
        ];
        onChange({
          startDate: toIsoBound(start, false),
          endDate: toIsoBound(end, true),
        });
      }}
    />
  );
}
