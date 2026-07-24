import { memo, useEffect, useRef, useState } from "react";
import { Checkbox } from "@mantine/core";
import { IconArrowsDiagonal, IconGripVertical } from "@tabler/icons-react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  draggable,
  dropTargetForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import {
  attachClosestEdge,
  extractClosestEdge,
  type Edge,
} from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import type {
  BaseCellValue,
  IBaseProperty,
  IBaseRow,
} from "@/features/base/types/base.types";
import { TableCell } from "./table-cell";
import { GUTTER_WIDTH, ROW_HEIGHT } from "./columns";
import styles from "./table-view.module.css";

const ROW_DRAG_TYPE = "base-table-row";

export interface DataRowProps {
  row: IBaseRow;
  /** 1-based display number for the gutter. */
  displayIndex: number;
  /** absolute Y offset from the virtualiser. */
  top: number;
  totalWidth: number;
  columns: IBaseProperty[];
  widths: Record<string, number>;
  selected: boolean;
  selectable: boolean;
  canReorder: boolean;
  contextId: symbol;
  dense?: boolean;
  activeColIndex: number | null;
  editingColIndex: number | null;
  onToggleSelected: (rowId: string, next: boolean) => void;
  onActivate: (rowId: string, colIndex: number) => void;
  onStartEdit: (rowId: string, colIndex: number) => void;
  onStopEdit: () => void;
  onCommit: (property: IBaseProperty, row: IBaseRow, value: BaseCellValue) => void;
  onExpand: (row: IBaseRow) => void;
  onReorderRow: (sourceRowId: string, targetRowId: string, edge: Edge) => void;
}

function DataRowInner(props: DataRowProps) {
  const {
    row,
    displayIndex,
    top,
    totalWidth,
    columns,
    widths,
    selected,
    selectable,
    canReorder,
    contextId,
    dense,
    activeColIndex,
    editingColIndex,
    onToggleSelected,
    onActivate,
    onStartEdit,
    onStopEdit,
    onCommit,
    onExpand,
    onReorderRow,
  } = props;

  const ref = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLSpanElement>(null);
  const [dragging, setDragging] = useState(false);
  const [dropEdge, setDropEdge] = useState<Edge | null>(null);

  useEffect(() => {
    const el = ref.current;
    const handle = handleRef.current;
    if (!el) return;
    const cleanups: Array<() => void> = [];

    if (canReorder && handle) {
      cleanups.push(
        draggable({
          element: el,
          dragHandle: handle,
          getInitialData: () => ({
            type: ROW_DRAG_TYPE,
            uniqueContextId: contextId,
            rowId: row.id,
          }),
          onDragStart: () => setDragging(true),
          onDrop: () => setDragging(false),
        }),
      );
    }

    if (canReorder) {
      cleanups.push(
        dropTargetForElements({
          element: el,
          canDrop: ({ source }) =>
            source.data.type === ROW_DRAG_TYPE &&
            source.data.uniqueContextId === contextId &&
            source.data.rowId !== row.id,
          getData: ({ input, element }) =>
            attachClosestEdge(
              { type: ROW_DRAG_TYPE, rowId: row.id },
              { input, element, allowedEdges: ["top", "bottom"] },
            ),
          onDrag: ({ self }) => setDropEdge(extractClosestEdge(self.data)),
          onDragLeave: () => setDropEdge(null),
          onDrop: ({ source, self }) => {
            setDropEdge(null);
            const edge = extractClosestEdge(self.data);
            const sourceId = source.data.rowId as string;
            if (edge && sourceId) onReorderRow(sourceId, row.id, edge);
          },
        }),
      );
    }

    return combine(...cleanups);
  }, [row.id, canReorder, contextId, onReorderRow]);

  return (
    <div
      ref={ref}
      className={styles.row}
      style={{
        transform: `translateY(${top}px)`,
        height: ROW_HEIGHT,
        width: totalWidth,
      }}
      data-selected={selected || undefined}
      data-dragging={dragging || undefined}
      data-drop-edge={dropEdge ?? undefined}
      role="row"
    >
      <div className={styles.gutter} style={{ width: GUTTER_WIDTH }}>
        {canReorder && (
          <span ref={handleRef} className={styles.dragHandle} aria-hidden>
            <IconGripVertical size={13} />
          </span>
        )}
        {selectable ? (
          <Checkbox
            size="xs"
            checked={selected}
            onChange={(e) => onToggleSelected(row.id, e.currentTarget.checked)}
            aria-label={`Select row ${displayIndex}`}
          />
        ) : (
          <span className={styles.gutterNum}>{displayIndex}</span>
        )}
        <IconArrowsDiagonal
          size={13}
          className={styles.dragHandle}
          style={{ cursor: "pointer" }}
          onClick={() => onExpand(row)}
        />
      </div>

      {columns.map((property, colIndex) => (
        <TableCell
          key={property.id}
          property={property}
          row={row}
          width={widths[property.id]}
          colIndex={colIndex}
          active={activeColIndex === colIndex}
          editing={editingColIndex === colIndex}
          dense={dense}
          onActivate={onActivate}
          onStartEdit={onStartEdit}
          onStopEdit={onStopEdit}
          onCommit={onCommit}
        />
      ))}
    </div>
  );
}

export const DataRow = memo(DataRowInner);
