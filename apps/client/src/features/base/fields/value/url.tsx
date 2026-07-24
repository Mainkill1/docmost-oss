import { useState } from "react";
import { Anchor, TextInput } from "@mantine/core";
import { IconLink } from "@tabler/icons-react";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { cellToString, isValidUrl, TEXT_OPERATORS, toHref } from "./shared";

function UrlCell({ value }: CellRendererProps) {
  const str = cellToString(value);
  if (!str) return null;
  if (!isValidUrl(str)) {
    return <span>{str}</span>;
  }
  return (
    <Anchor
      href={toHref(str)}
      target="_blank"
      rel="noopener noreferrer"
      size="sm"
      lineClamp={1}
      onClick={(e) => e.stopPropagation()}
    >
      {str}
    </Anchor>
  );
}

function UrlEditor({ value, onChange, onCommit, onCancel, autoFocus }: CellEditorProps) {
  const [draft, setDraft] = useState(cellToString(value));
  return (
    <TextInput
      value={draft}
      autoFocus={autoFocus}
      variant="unstyled"
      size="sm"
      type="url"
      inputMode="url"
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

function UrlRowDetail({ value, property, onChange, readOnly }: RowDetailFieldProps) {
  const str = cellToString(value);
  return (
    <TextInput
      label={property.name}
      value={str}
      readOnly={readOnly}
      type="url"
      error={str && !isValidUrl(str) ? true : undefined}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  );
}

export const urlFieldDescriptor: FieldDescriptor = {
  type: "url",
  icon: IconLink,
  label: "URL",
  CellRenderer: UrlCell,
  CellEditor: UrlEditor,
  RowDetailField: UrlRowDetail,
  defaultTypeOptions: () => ({}),
  filterInputKind: "text",
  isSystem: false,
  supportedOperators: TEXT_OPERATORS,
};
