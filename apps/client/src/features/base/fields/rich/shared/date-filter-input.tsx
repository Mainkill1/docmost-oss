/**
 * Shared date-filter input (Unit F2).
 *
 * The filter builder (Unit G) mounts this for any `date`-kind filter input. It
 * produces a `DateFilterValue` in one of the three contract modes:
 *   - exact:    a specific date
 *   - relative: a named anchor (today, oneWeekAgo, ...)
 *   - range:    a direction (past/this/next) x unit (week/month/year) window
 *
 * `isWithin` is meaningful for range/relative; before/after/onOrBefore/onOrAfter
 * pair naturally with exact/relative. This component owns only the VALUE widget;
 * the operator select is owned by G.
 */

import React from "react";
import { Group, SegmentedControl, Select, Stack, TextInput } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type {
  DateFilterValue,
  DateRangeDir,
  DateRangeUnit,
  RelativeDateAnchor,
} from "@/features/base/types/base.types";
import { isoToInputValue, inputValueToIso } from "./date-format";

const RELATIVE_ANCHORS: { value: RelativeDateAnchor; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "yesterday", label: "Yesterday" },
  { value: "oneWeekAgo", label: "One week ago" },
  { value: "oneWeekFromNow", label: "One week from now" },
  { value: "oneMonthAgo", label: "One month ago" },
  { value: "oneMonthFromNow", label: "One month from now" },
];

const RANGE_DIRS: { value: DateRangeDir; label: string }[] = [
  { value: "past", label: "Past" },
  { value: "this", label: "This" },
  { value: "next", label: "Next" },
];

const RANGE_UNITS: { value: DateRangeUnit; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

type Mode = DateFilterValue["mode"];

interface DateFilterInputProps {
  value?: DateFilterValue;
  onChange: (value: DateFilterValue) => void;
}

export function DateFilterInput({ value, onChange }: DateFilterInputProps) {
  const { t } = useTranslation();
  const mode: Mode = value?.mode ?? "exact";

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    if (next === "exact") onChange({ mode: "exact", date: "" });
    else if (next === "relative") onChange({ mode: "relative", anchor: "today" });
    else onChange({ mode: "range", dir: "this", unit: "week" });
  };

  return (
    <Stack gap="xs">
      <SegmentedControl
        size="xs"
        value={mode}
        onChange={(v) => switchMode(v as Mode)}
        data={[
          { value: "exact", label: t("Exact") },
          { value: "relative", label: t("Relative") },
          { value: "range", label: t("Range") },
        ]}
      />

      {mode === "exact" && (
        <TextInput
          type="date"
          size="xs"
          value={isoToInputValue(
            value?.mode === "exact" ? value.date : "",
            false,
          )}
          onChange={(e) =>
            onChange({
              mode: "exact",
              date: inputValueToIso(e.currentTarget.value) ?? "",
            })
          }
        />
      )}

      {mode === "relative" && (
        <Select
          size="xs"
          data={RELATIVE_ANCHORS.map((a) => ({ value: a.value, label: t(a.label) }))}
          value={value?.mode === "relative" ? value.anchor : "today"}
          onChange={(v) =>
            v && onChange({ mode: "relative", anchor: v as RelativeDateAnchor })
          }
          allowDeselect={false}
          comboboxProps={{ withinPortal: true }}
        />
      )}

      {mode === "range" && (
        <Group gap="xs" wrap="nowrap">
          <Select
            size="xs"
            flex={1}
            data={RANGE_DIRS.map((d) => ({ value: d.value, label: t(d.label) }))}
            value={value?.mode === "range" ? value.dir : "this"}
            onChange={(v) =>
              v &&
              onChange({
                mode: "range",
                dir: v as DateRangeDir,
                unit: value?.mode === "range" ? value.unit : "week",
              })
            }
            allowDeselect={false}
            comboboxProps={{ withinPortal: true }}
          />
          <Select
            size="xs"
            flex={1}
            data={RANGE_UNITS.map((u) => ({ value: u.value, label: t(u.label) }))}
            value={value?.mode === "range" ? value.unit : "week"}
            onChange={(v) =>
              v &&
              onChange({
                mode: "range",
                dir: value?.mode === "range" ? value.dir : "this",
                unit: v as DateRangeUnit,
              })
            }
            allowDeselect={false}
            comboboxProps={{ withinPortal: true }}
          />
        </Group>
      )}
    </Stack>
  );
}
