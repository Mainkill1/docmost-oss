import { useState } from "react";
import { Text, Textarea } from "@mantine/core";
import { IconAlignLeft } from "@tabler/icons-react";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { cellToString, TEXT_OPERATORS } from "./shared";

function LongTextCell({ value, dense }: CellRendererProps) {
  const str = cellToString(value);
  if (!str) return null;
  return (
    <Text size="sm" lineClamp={dense ? 1 : 2} style={{ whiteSpace: "pre-wrap" }}>
      {str}
    </Text>
  );
}

function LongTextEditor({ value, onChange, onCommit, onCancel, autoFocus }: CellEditorProps) {
  const [draft, setDraft] = useState(cellToString(value));
  return (
    <Textarea
      value={draft}
      autoFocus={autoFocus}
      variant="unstyled"
      size="sm"
      autosize
      minRows={2}
      styles={{ input: { paddingInline: 8 } }}
      onChange={(e) => {
        setDraft(e.currentTarget.value);
        onChange(e.currentTarget.value);
      }}
      onBlur={() => onCommit?.()}
      onKeyDown={(e) => {
        // Enter inserts a newline; Cmd/Ctrl+Enter commits.
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onCommit?.();
        if (e.key === "Escape") onCancel?.();
      }}
    />
  );
}

function LongTextRowDetail({ value, property, onChange, readOnly }: RowDetailFieldProps) {
  return (
    <Textarea
      label={property.name}
      value={cellToString(value)}
      readOnly={readOnly}
      autosize
      minRows={3}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  );
}

export const longTextFieldDescriptor: FieldDescriptor = {
  type: "longText",
  icon: IconAlignLeft,
  label: "Long text",
  CellRenderer: LongTextCell,
  CellEditor: LongTextEditor,
  RowDetailField: LongTextRowDetail,
  defaultTypeOptions: () => ({}),
  filterInputKind: "text",
  isSystem: false,
  supportedOperators: TEXT_OPERATORS,
};
