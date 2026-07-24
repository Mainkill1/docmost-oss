import { useEffect, useRef, useState } from "react";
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
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import type {
  IBase,
  IBaseProperty,
  IBaseView,
} from "@/features/base/types/base.types";
import { ConvertingBadge } from "@/features/base/property-ui/converting-badge";
import { FieldHeaderMenu } from "@/features/base/property-ui/field-header-menu";
import { MIN_COL_WIDTH } from "./columns";
import styles from "./table-view.module.css";

const HEADER_DRAG_TYPE = "base-table-column";

export interface HeaderCellProps {
  base: IBase;
  view: IBaseView;
  property: IBaseProperty;
  width: number;
  contextId: symbol;
  canEdit: boolean;
  /** live width while dragging the resize handle. */
  onResize: (propertyId: string, width: number) => void;
  /** committed width on pointer-up (host persists to the view config). */
  onResizeEnd: (propertyId: string, width: number) => void;
  /** reorder request: drop `sourceId` before/after this column. */
  onReorder: (sourceId: string, targetId: string, edge: Edge) => void;
}

/**
 * A column header: type icon + name, a right-edge resize handle (pointer-drag),
 * and pragmatic-drag-and-drop wiring to reorder columns (closest-edge left/
 * right drop indicator). Reorder + resize are gated behind `canEdit`.
 */
export function HeaderCell({
  base,
  view,
  property,
  width,
  contextId,
  canEdit,
  onResize,
  onResizeEnd,
  onReorder,
}: HeaderCellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [dropEdge, setDropEdge] = useState<Edge | null>(null);
  const [resizing, setResizing] = useState(false);

  const descriptor = getFieldDescriptor(property.type);
  const Icon = descriptor.icon;

  // Column drag-and-drop reorder.
  useEffect(() => {
    const el = ref.current;
    if (!el || !canEdit) return;
    return combine(
      draggable({
        element: el,
        getInitialData: () => ({
          type: HEADER_DRAG_TYPE,
          uniqueContextId: contextId,
          propertyId: property.id,
        }),
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
        canDrag: () => !resizing,
      }),
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) =>
          source.data.type === HEADER_DRAG_TYPE &&
          source.data.uniqueContextId === contextId &&
          source.data.propertyId !== property.id,
        getData: ({ input, element }) =>
          attachClosestEdge(
            { type: HEADER_DRAG_TYPE, propertyId: property.id },
            { input, element, allowedEdges: ["left", "right"] },
          ),
        onDrag: ({ self }) => setDropEdge(extractClosestEdge(self.data)),
        onDragLeave: () => setDropEdge(null),
        onDrop: ({ source, self }) => {
          setDropEdge(null);
          const edge = extractClosestEdge(self.data);
          const sourceId = source.data.propertyId as string;
          if (edge && sourceId) onReorder(sourceId, property.id, edge);
        },
      }),
    );
  }, [property.id, contextId, canEdit, resizing, onReorder]);

  const startResize = (e: React.PointerEvent) => {
    if (!canEdit) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = width;
    setResizing(true);
    const move = (ev: PointerEvent) => {
      const w = Math.max(MIN_COL_WIDTH, Math.round(startW + (ev.clientX - startX)));
      onResize(property.id, w);
    };
    const up = (ev: PointerEvent) => {
      const w = Math.max(MIN_COL_WIDTH, Math.round(startW + (ev.clientX - startX)));
      onResizeEnd(property.id, w);
      setResizing(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      ref={ref}
      className={styles.headerCell}
      style={{ width, minWidth: width, maxWidth: width }}
      data-dragging={dragging || undefined}
      data-drop-edge={dropEdge ?? undefined}
      role="columnheader"
      title={property.name}
    >
      <Icon size={14} />
      <span className={styles.headerLabel}>{property.name}</span>
      <ConvertingBadge property={property} />
      <FieldHeaderMenu base={base} view={view} property={property} />
      {canEdit && (
        <div
          className={styles.resizer}
          data-resizing={resizing || undefined}
          onPointerDown={startResize}
          onDoubleClick={(e) => e.stopPropagation()}
        />
      )}
    </div>
  );
}
