import { Text } from "@mantine/core";
import type { ComponentType } from "react";
import type {
  CellEditorProps,
  CellRendererProps,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import type { BaseCellValue, IBaseRow } from "@/features/base/types/base.types";
import { formatDateCell } from "./format-date";

/**
 * Shared read-only display for the system date types (createdAt / lastEditedAt).
 * Value comes from the row via the descriptor's `systemAccessor`; the grid feeds
 * that as `value`, but we defensively re-derive from the row if it is absent.
 */
export function makeSystemDateComponents(accessor: (row: IBaseRow) => BaseCellValue) {
  const resolve = (value: BaseCellValue, row: IBaseRow): BaseCellValue =>
    value != null ? value : accessor(row);

  const Cell: ComponentType<CellRendererProps> = ({ value, row }) => {
    const text = formatDateCell(resolve(value, row));
    if (!text) return null;
    return (
      <Text size="sm" c="dimmed" lineClamp={1}>
        {text}
      </Text>
    );
  };

  // Read-only: the "editor" is just the display; it never mutates.
  const Editor: ComponentType<CellEditorProps> = ({ value, row }) => (
    <Text size="sm" c="dimmed" px={8} lineClamp={1}>
      {formatDateCell(resolve(value, row))}
    </Text>
  );

  const RowDetail: ComponentType<RowDetailFieldProps> = ({ value, property, row }) => (
    <div>
      <Text size="sm" fw={500} mb={4}>
        {property.name}
      </Text>
      <Text size="sm" c="dimmed">
        {formatDateCell(resolve(value, row)) || "—"}
      </Text>
    </div>
  );

  return { Cell, Editor, RowDetail };
}
