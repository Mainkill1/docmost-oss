import { useEffect, useRef, useState } from "react";
import { Card, Stack, Text } from "@mantine/core";
import { draggable } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import type {
  BaseCellValue,
  IBaseProperty,
  IBaseRow,
} from "@/features/base/types/base.types";
import { KANBAN_CARD, type CardDragData } from "./kanban-dnd";
import { readCellValue } from "./kanban-model";
import styles from "./kanban.module.css";

interface KanbanCardProps {
  row: IBaseRow;
  laneKey: string;
  contextId: symbol;
  /** the primary (title) property, if any. */
  titleProperty?: IBaseProperty;
  /** configurable card-face fields (excludes primary + group-by). */
  faceProperties: IBaseProperty[];
  canDrag: boolean;
  onOpen?: (row: IBaseRow) => void;
}

function CellFace({
  property,
  row,
  showLabel,
}: {
  property: IBaseProperty;
  row: IBaseRow;
  showLabel: boolean;
}) {
  const desc = getFieldDescriptor(property.type);
  const value: BaseCellValue = readCellValue(property, row);
  return (
    <div className={styles.cardField}>
      {showLabel && (
        <Text component="span" className={styles.cardFieldLabel}>
          {property.name}
        </Text>
      )}
      <desc.CellRenderer value={value} property={property} row={row} dense />
    </div>
  );
}

export function KanbanCard({
  row,
  laneKey,
  contextId,
  titleProperty,
  faceProperties,
  canDrag,
  onOpen,
}: KanbanCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !canDrag) return;
    return draggable({
      element: el,
      getInitialData: (): CardDragData => ({
        kind: KANBAN_CARD,
        contextId,
        rowId: row.id,
        fromLane: laneKey,
      }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    });
  }, [row.id, laneKey, contextId, canDrag]);

  return (
    <Card
      ref={ref}
      withBorder
      radius="sm"
      padding="xs"
      className={`${styles.card} ${dragging ? styles.cardDragging : ""}`}
      onClick={() => onOpen?.(row)}
    >
      <Stack gap={6}>
        {titleProperty ? (
          <CellFace property={titleProperty} row={row} showLabel={false} />
        ) : (
          <Text fw={500} size="sm" c="dimmed">
            {row.id.slice(0, 8)}
          </Text>
        )}
        {faceProperties.map((p) => (
          <CellFace key={p.id} property={p} row={row} showLabel />
        ))}
      </Stack>
    </Card>
  );
}
