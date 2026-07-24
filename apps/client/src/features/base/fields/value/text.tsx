import { useState } from "react";
import { Switch, Text, TextInput } from "@mantine/core";
import { IconLetterCase } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldConfigUIProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import type { IBaseTypeOptions } from "@/features/base/types/base.types";
import { cellToString, TEXT_OPERATORS } from "./shared";

function TextCell({ value }: CellRendererProps) {
  const str = cellToString(value);
  if (!str) return null;
  return (
    <Text size="sm" lineClamp={1}>
      {str}
    </Text>
  );
}

function TextEditor({ value, onChange, onCommit, onCancel, autoFocus }: CellEditorProps) {
  const [draft, setDraft] = useState(cellToString(value));
  return (
    <TextInput
      value={draft}
      autoFocus={autoFocus}
      variant="unstyled"
      size="sm"
      styles={{ input: { height: "100%", paddingInline: 8 } }}
      onChange={(e) => {
        setDraft(e.currentTarget.value);
        onChange(e.currentTarget.value);
      }}
      onBlur={() => onCommit?.()}
      onKeyDown={(e) => {
        if (e.key === "Enter") onCommit?.();
        if (e.key === "Escape") onCancel?.();
      }}
    />
  );
}

function TextRowDetail({ value, property, onChange, readOnly }: RowDetailFieldProps) {
  return (
    <TextInput
      label={property.name}
      value={cellToString(value)}
      readOnly={readOnly}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  );
}

function TextConfig({ typeOptions, onChange }: FieldConfigUIProps) {
  const { t } = useTranslation();
  const patch = (p: Partial<IBaseTypeOptions>) => onChange({ ...typeOptions, ...p });
  return (
    <Switch
      label={t("Rich text")}
      checked={Boolean(typeOptions.richText)}
      onChange={(e) => patch({ richText: e.currentTarget.checked })}
    />
  );
}

export const textFieldDescriptor: FieldDescriptor = {
  type: "text",
  icon: IconLetterCase,
  label: "Text",
  CellRenderer: TextCell,
  CellEditor: TextEditor,
  RowDetailField: TextRowDetail,
  ConfigUI: TextConfig,
  defaultTypeOptions: () => ({ richText: false }),
  filterInputKind: "text",
  isSystem: false,
  supportedOperators: TEXT_OPERATORS,
};
