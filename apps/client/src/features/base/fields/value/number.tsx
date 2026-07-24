import { useState } from "react";
import {
  Group,
  NumberInput,
  Progress,
  Select,
  Text,
  TextInput,
} from "@mantine/core";
import { IconNumber123 } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldConfigUIProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import type {
  BaseCellValue,
  IBaseTypeOptions,
  NumberFormat,
} from "@/features/base/types/base.types";
import {
  cellToNumber,
  formatNumber,
  NUMBER_OPERATORS,
  toProgressPercent,
} from "./shared";

function NumberDisplay({ value, property }: CellRendererProps) {
  const num = cellToNumber(value);
  if (num === null) return null;
  const opts = property.typeOptions;

  if (opts?.format === "progress") {
    const pct = toProgressPercent(num);
    return (
      <Group gap={6} wrap="nowrap" w="100%">
        <Progress value={pct} size="sm" style={{ flex: 1 }} />
        <Text size="xs" c="dimmed">
          {formatNumber(num, opts)}
        </Text>
      </Group>
    );
  }

  return (
    <Text size="sm" ta="right" lineClamp={1}>
      {formatNumber(num, opts)}
    </Text>
  );
}

/** Convert a Mantine NumberInput value into a numeric cell (or null). */
function toCell(v: number | string): BaseCellValue {
  if (v === "" || v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function NumberEditor({ value, onChange, onCommit, onCancel, autoFocus }: CellEditorProps) {
  const [draft, setDraft] = useState<number | string>(cellToNumber(value) ?? "");
  return (
    <NumberInput
      value={draft}
      autoFocus={autoFocus}
      variant="unstyled"
      size="sm"
      hideControls
      styles={{ input: { textAlign: "right", height: "100%", paddingInline: 8 } }}
      onChange={(v) => {
        setDraft(v);
        onChange(toCell(v));
      }}
      onBlur={() => onCommit?.()}
      onKeyDown={(e) => {
        if (e.key === "Enter") onCommit?.();
        if (e.key === "Escape") onCancel?.();
      }}
    />
  );
}

function NumberRowDetail({ value, property, onChange, readOnly }: RowDetailFieldProps) {
  return (
    <NumberInput
      label={property.name}
      value={cellToNumber(value) ?? ""}
      readOnly={readOnly}
      onChange={(v) => onChange(toCell(v))}
    />
  );
}

const FORMAT_OPTIONS: { value: NumberFormat; label: string }[] = [
  { value: "plain", label: "Plain" },
  { value: "currency", label: "Currency" },
  { value: "percent", label: "Percent" },
  { value: "progress", label: "Progress" },
];

function NumberConfig({ typeOptions, onChange }: FieldConfigUIProps) {
  const { t } = useTranslation();
  const patch = (p: Partial<IBaseTypeOptions>) => onChange({ ...typeOptions, ...p });
  const format = (typeOptions.format ?? "plain") as NumberFormat;

  return (
    <>
      <Select
        label={t("Format")}
        data={FORMAT_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
        value={format}
        allowDeselect={false}
        onChange={(v) => patch({ format: (v as NumberFormat) ?? "plain" })}
      />
      <NumberInput
        label={t("Precision")}
        min={0}
        max={10}
        value={typeOptions.precision ?? 0}
        onChange={(v) =>
          patch({ precision: typeof v === "number" ? v : Number(v) || 0 })
        }
      />
      <Select
        label={t("Separators")}
        data={[
          { value: "comma", label: t("1,234.56") },
          { value: "space", label: t("1 234.56") },
          { value: "none", label: t("1234.56") },
        ]}
        value={typeOptions.separators ?? "comma"}
        allowDeselect={false}
        onChange={(v) => patch({ separators: v ?? "comma" })}
      />
      {format === "currency" && (
        <Group grow>
          <TextInput
            label={t("Currency code")}
            placeholder="USD"
            value={typeOptions.currencyCode ?? ""}
            onChange={(e) => patch({ currencyCode: e.currentTarget.value })}
          />
          <TextInput
            label={t("Currency symbol")}
            placeholder="$"
            value={typeOptions.currencySymbol ?? ""}
            onChange={(e) => patch({ currencySymbol: e.currentTarget.value })}
          />
        </Group>
      )}
    </>
  );
}

export const numberFieldDescriptor: FieldDescriptor = {
  type: "number",
  icon: IconNumber123,
  label: "Number",
  CellRenderer: NumberDisplay,
  CellEditor: NumberEditor,
  RowDetailField: NumberRowDetail,
  ConfigUI: NumberConfig,
  defaultTypeOptions: () => ({ format: "plain", precision: 0, separators: "comma" }),
  filterInputKind: "number",
  isSystem: false,
  supportedOperators: NUMBER_OPERATORS,
};
