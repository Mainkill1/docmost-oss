import { useState } from "react";
import { Anchor, TextInput } from "@mantine/core";
import { IconMail } from "@tabler/icons-react";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { cellToString, isValidEmail, TEXT_OPERATORS } from "./shared";

function EmailCell({ value }: CellRendererProps) {
  const str = cellToString(value);
  if (!str) return null;
  if (!isValidEmail(str)) {
    return <span>{str}</span>;
  }
  return (
    <Anchor
      href={`mailto:${str}`}
      size="sm"
      lineClamp={1}
      onClick={(e) => e.stopPropagation()}
    >
      {str}
    </Anchor>
  );
}

function EmailEditor({ value, onChange, onCommit, onCancel, autoFocus }: CellEditorProps) {
  const [draft, setDraft] = useState(cellToString(value));
  return (
    <TextInput
      value={draft}
      autoFocus={autoFocus}
      variant="unstyled"
      size="sm"
      type="email"
      inputMode="email"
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

function EmailRowDetail({ value, property, onChange, readOnly }: RowDetailFieldProps) {
  const str = cellToString(value);
  return (
    <TextInput
      label={property.name}
      value={str}
      readOnly={readOnly}
      type="email"
      error={str && !isValidEmail(str) ? true : undefined}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  );
}

export const emailFieldDescriptor: FieldDescriptor = {
  type: "email",
  icon: IconMail,
  label: "Email",
  CellRenderer: EmailCell,
  CellEditor: EmailEditor,
  RowDetailField: EmailRowDetail,
  defaultTypeOptions: () => ({}),
  filterInputKind: "text",
  isSystem: false,
  supportedOperators: TEXT_OPERATORS,
};
