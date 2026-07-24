/**
 * `date` field descriptor (Unit F2). Cell stores an ISO-8601 UTC string; render
 * honors dateFormat/timeFormat/includeTime. The filter widget is the shared
 * DateFilterInput (exact/relative/range) — see filterInputKind "date".
 */

import React from "react";
import { Group, NativeSelect, Stack, Switch, TextInput } from "@mantine/core";
import { IconCalendar } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldConfigUIProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import type { IBaseTypeOptions } from "@/features/base/types/base.types";
import {
  DATE_FORMAT_PRESETS,
  formatDateCell,
  inputValueToIso,
  isoToInputValue,
} from "./shared/date-format";

function DateCellRenderer({ value, property }: CellRendererProps) {
  const text = formatDateCell(value, property.typeOptions);
  return text ? <span>{text}</span> : null;
}

function DateInput({
  value,
  typeOptions,
  autoFocus,
  onChange,
  onCommit,
  onCancel,
}: {
  value: any;
  typeOptions: IBaseTypeOptions | null | undefined;
  autoFocus?: boolean;
  onChange: (v: any) => void;
  onCommit?: () => void;
  onCancel?: () => void;
}) {
  const includeTime = !!typeOptions?.includeTime;
  return (
    <TextInput
      type={includeTime ? "datetime-local" : "date"}
      size="xs"
      autoFocus={autoFocus}
      value={isoToInputValue(value, includeTime)}
      onChange={(e) => onChange(inputValueToIso(e.currentTarget.value))}
      onBlur={() => onCommit?.()}
      onKeyDown={(e) => {
        if (e.key === "Enter") onCommit?.();
        if (e.key === "Escape") onCancel?.();
      }}
    />
  );
}

function DateCellEditor(props: CellEditorProps) {
  return (
    <DateInput
      value={props.value}
      typeOptions={props.property.typeOptions}
      autoFocus={props.autoFocus}
      onChange={props.onChange}
      onCommit={props.onCommit}
      onCancel={props.onCancel}
    />
  );
}

function DateRowDetailField(props: RowDetailFieldProps) {
  if (props.readOnly) {
    return <DateCellRenderer value={props.value} property={props.property} row={props.row} />;
  }
  return (
    <DateInput
      value={props.value}
      typeOptions={props.property.typeOptions}
      onChange={props.onChange}
    />
  );
}

function DateConfigUI({ typeOptions, onChange }: FieldConfigUIProps) {
  const { t } = useTranslation();
  return (
    <Stack gap="xs">
      <NativeSelect
        size="xs"
        label={t("Date format")}
        value={typeOptions.dateFormat || "YYYY-MM-DD"}
        onChange={(e) => onChange({ ...typeOptions, dateFormat: e.currentTarget.value })}
        data={DATE_FORMAT_PRESETS.map((p) => ({ value: p.value, label: p.label }))}
      />
      <Switch
        label={t("Include time")}
        checked={!!typeOptions.includeTime}
        onChange={(e) =>
          onChange({ ...typeOptions, includeTime: e.currentTarget.checked })
        }
      />
      {typeOptions.includeTime && (
        <Group gap="xs">
          <NativeSelect
            size="xs"
            label={t("Time format")}
            value={typeOptions.timeFormat || "12h"}
            onChange={(e) =>
              onChange({
                ...typeOptions,
                timeFormat: e.currentTarget.value as "12h" | "24h",
              })
            }
            data={[
              { value: "12h", label: t("12-hour") },
              { value: "24h", label: t("24-hour") },
            ]}
          />
        </Group>
      )}
    </Stack>
  );
}

export const dateField: FieldDescriptor = {
  type: "date",
  icon: IconCalendar,
  label: "Date",
  CellRenderer: DateCellRenderer,
  CellEditor: DateCellEditor,
  RowDetailField: DateRowDetailField,
  ConfigUI: DateConfigUI,
  defaultTypeOptions: (): IBaseTypeOptions => ({
    dateFormat: "YYYY-MM-DD",
    timeFormat: "12h",
    includeTime: false,
  }),
  filterInputKind: "date",
  isSystem: false,
  supportedOperators: [
    "eq",
    "before",
    "after",
    "onOrBefore",
    "onOrAfter",
    "isWithin",
    "isEmpty",
    "isNotEmpty",
  ],
};
