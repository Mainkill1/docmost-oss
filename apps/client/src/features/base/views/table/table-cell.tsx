import { memo, useRef, useState } from "react";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import type {
  BaseCellValue,
  IBaseProperty,
  IBaseRow,
} from "@/features/base/types/base.types";
import { resolveCellValue, isEditableProperty } from "./columns";
import styles from "./table-view.module.css";

export interface TableCellProps {
  property: IBaseProperty;
  row: IBaseRow;
  width: number;
  colIndex: number;
  active: boolean;
  editing: boolean;
  dense?: boolean;
  /** enter edit mode for this cell (host owns the active-cell/edit model). */
  onActivate: (rowId: string, colIndex: number) => void;
  onStartEdit: (rowId: string, colIndex: number) => void;
  onStopEdit: () => void;
  /** persist a committed value (host debounces into an updateRow mutation). */
  onCommit: (property: IBaseProperty, row: IBaseRow, value: BaseCellValue) => void;
}

/**
 * A single grid cell. Display mode delegates to the field descriptor's
 * `CellRenderer`; double-click / Enter swaps in its `CellEditor`. The staged
 * value lives locally until commit (Enter/blur), then is lifted to the host's
 * updateRow mutation. System/computed columns are read-only.
 */
function TableCellInner({
  property,
  row,
  width,
  colIndex,
  active,
  editing,
  dense,
  onActivate,
  onStartEdit,
  onStopEdit,
  onCommit,
}: TableCellProps) {
  const descriptor = getFieldDescriptor(property.type);
  const editable = isEditableProperty(property);
  const value = resolveCellValue(property, row);

  // Staged (uncommitted) value while the editor is open.
  const [draft, setDraft] = useState<BaseCellValue>(value);
  const draftRef = useRef<BaseCellValue>(value);

  const beginEdit = () => {
    if (!editable) return;
    setDraft(value);
    draftRef.current = value;
    onStartEdit(row.id, colIndex);
  };

  const commit = () => {
    if (draftRef.current !== value) {
      onCommit(property, row, draftRef.current);
    }
    onStopEdit();
  };

  const cancel = () => onStopEdit();

  const { CellRenderer, CellEditor } = descriptor;

  return (
    <div
      className={styles.cell}
      style={{ width, minWidth: width, maxWidth: width }}
      data-active={active || undefined}
      data-editing={editing || undefined}
      data-col={colIndex}
      role="gridcell"
      onMouseDown={() => onActivate(row.id, colIndex)}
      onDoubleClick={beginEdit}
    >
      {editing && editable ? (
        <div className={styles.cellEditor}>
          <CellEditor
            value={draft}
            property={property}
            row={row}
            autoFocus
            onChange={(v) => {
              draftRef.current = v;
              setDraft(v);
            }}
            onCommit={commit}
            onCancel={cancel}
          />
        </div>
      ) : (
        <div className={styles.cellContent}>
          <CellRenderer
            value={value}
            property={property}
            row={row}
            dense={dense}
          />
        </div>
      )}
    </div>
  );
}

export const TableCell = memo(TableCellInner);
