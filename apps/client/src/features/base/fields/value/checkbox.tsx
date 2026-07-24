import { Checkbox, Switch } from "@mantine/core";
import { IconCheckbox } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldConfigUIProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { BOOLEAN_OPERATORS, cellToBool } from "./shared";

function CheckboxCell({ value }: CellRendererProps) {
  return <Checkbox checked={cellToBool(value)} readOnly size="sm" />;
}

function CheckboxEditor({ value, onChange, onCommit }: CellEditorProps) {
  const checked = cellToBool(value);
  return (
    <Checkbox
      checked={checked}
      autoFocus
      size="sm"
      onChange={(e) => {
        onChange(e.currentTarget.checked);
        onCommit?.();
      }}
    />
  );
}

function CheckboxRowDetail({ value, property, onChange, readOnly }: RowDetailFieldProps) {
  return (
    <Checkbox
      label={property.name}
      checked={cellToBool(value)}
      readOnly={readOnly}
      onChange={(e) => onChange(e.currentTarget.checked)}
    />
  );
}

function CheckboxConfig({ typeOptions, onChange }: FieldConfigUIProps) {
  const { t } = useTranslation();
  return (
    <Switch
      label={t("Default: checked")}
      checked={Boolean(typeOptions.defaultValue)}
      onChange={(e) =>
        onChange({ ...typeOptions, defaultValue: e.currentTarget.checked })
      }
    />
  );
}

export const checkboxFieldDescriptor: FieldDescriptor = {
  type: "checkbox",
  icon: IconCheckbox,
  label: "Checkbox",
  CellRenderer: CheckboxCell,
  CellEditor: CheckboxEditor,
  RowDetailField: CheckboxRowDetail,
  ConfigUI: CheckboxConfig,
  defaultTypeOptions: () => ({ defaultValue: false }),
  filterInputKind: "boolean",
  isSystem: false,
  supportedOperators: BOOLEAN_OPERATORS,
};
