import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { ActionIcon, Button, Center, Checkbox, Loader, Text } from "@mantine/core";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { generateJitteredKeyBetween } from "fractional-indexing-jittered";
import type { Edge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import type { BaseViewProps } from "@/features/base/registry/view-registry";
import {
  useCreateRowMutation,
  useDeleteManyRowsMutation,
  useReorderPropertyMutation,
  useReorderRowMutation,
  useUpdateRowMutation,
  useUpdateViewMutation,
} from "@/features/base/queries/use-base-mutations";
import type {
  BaseCellValue,
  IBaseProperty,
  IBaseRow,
} from "@/features/base/types/base.types";
import {
  GUTTER_WIDTH,
  HEADER_HEIGHT,
  ROW_HEIGHT,
  orderedPropertyIds,
  useVisibleColumns,
  widthFor,
} from "./columns";
import { FieldCreatePopover } from "@/features/base/property-ui/field-create-popover";
import { HeaderCell } from "./header-cell";
import { DataRow } from "./data-row";
import { RowDetailModal } from "./row-detail-modal";
import { useViewRows } from "./use-view-rows";
import styles from "./table-view.module.css";

/** Rows remaining below the viewport before the next keyset page is fetched. */
const PREFETCH_THRESHOLD = 12;

/** fractional-index between two positions; never throws on a non-monotonic pair. */
function safeKeyBetween(a: string | null, b: string | null): string {
  try {
    return generateJitteredKeyBetween(a, b);
  } catch {
    return generateJitteredKeyBetween(a, null);
  }
}

interface ActiveCell {
  rowId: string;
  colIndex: number;
}

/**
 * Bases — spreadsheet TABLE/GRID view (Work Unit D).
 *
 * Consumes the keyset/infinite rows stream (never materialises the whole table),
 * virtualises the row DOM, and renders each cell through the field-descriptor
 * registry. Supports inline cell editing, keyboard cell navigation, row-number
 * gutter, add-row, row selection + bulk delete, column resize/reorder, row
 * drag-reorder (fractional-index positions), and a row-detail modal.
 */
export function TableView({ base, view, embedded }: BaseViewProps) {
  const { t } = useTranslation();
  const pageId = base.pageId;
  const canEdit = base.permissions?.canEdit ?? false;

  const columns = useVisibleColumns(base, view);
  const propById = useMemo(
    () => new Map(base.properties.map((p) => [p.id, p])),
    [base.properties],
  );

  const {
    rows,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    hasActiveSort,
  } = useViewRows(base, view);

  // Mutations (all keyed by the base page id).
  const updateRow = useUpdateRowMutation(pageId);
  const createRow = useCreateRowMutation(pageId);
  const deleteManyRows = useDeleteManyRowsMutation(pageId);
  const reorderRow = useReorderRowMutation(pageId);
  const reorderProperty = useReorderPropertyMutation(pageId);
  const updateView = useUpdateViewMutation(pageId);

  // A stable per-instance symbol so drags from one grid never target another
  // (multiple embedded bases can coexist on a page).
  const contextIdRef = useRef<symbol>(Symbol("base-table"));
  const contextId = contextIdRef.current;

  // --- Column widths (local, seeded from the saved view config) -------------
  const [widths, setWidths] = useState<Record<string, number>>({});
  useEffect(() => {
    setWidths((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const p of columns) {
        if (next[p.id] == null) {
          next[p.id] = widthFor(p, view.config?.propertyWidths);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [columns, view.config?.propertyWidths]);

  const columnWidths = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of columns) {
      map[p.id] = widths[p.id] ?? widthFor(p, view.config?.propertyWidths);
    }
    return map;
  }, [columns, widths, view.config?.propertyWidths]);

  const bodyWidth = useMemo(
    () =>
      GUTTER_WIDTH + columns.reduce((sum, p) => sum + columnWidths[p.id], 0),
    [columns, columnWidths],
  );

  // --- Selection (lightweight Set — keeps memory low over large row sets) ---
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleSelected = useCallback((rowId: string, next: boolean) => {
    setSelected((prev) => {
      const s = new Set(prev);
      if (next) s.add(rowId);
      else s.delete(rowId);
      return s;
    });
  }, []);
  const loadedIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const allSelected =
    loadedIds.length > 0 && loadedIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0 && !allSelected;
  const toggleSelectAll = () =>
    setSelected(allSelected ? new Set() : new Set(loadedIds));

  // --- Active cell + inline edit model --------------------------------------
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [editing, setEditing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const focusGrid = useCallback(() => scrollRef.current?.focus(), []);

  const onActivate = useCallback((rowId: string, colIndex: number) => {
    setActiveCell({ rowId, colIndex });
    setEditing(false);
  }, []);
  const onStartEdit = useCallback((rowId: string, colIndex: number) => {
    setActiveCell({ rowId, colIndex });
    setEditing(true);
  }, []);
  const onStopEdit = useCallback(() => {
    setEditing(false);
    // return focus to the grid so keyboard nav resumes.
    requestAnimationFrame(() => scrollRef.current?.focus());
  }, []);

  const onCommit = useCallback(
    (property: IBaseProperty, row: IBaseRow, value: BaseCellValue) => {
      updateRow.mutate({ rowId: row.id, cells: { [property.id]: value } });
    },
    [updateRow],
  );

  // --- Virtualiser ----------------------------------------------------------
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });
  const virtualItems = virtualizer.getVirtualItems();

  // Fetch the next keyset page when the tail of the loaded window is in view.
  useEffect(() => {
    const last = virtualItems[virtualItems.length - 1];
    if (!last) return;
    if (
      last.index >= rows.length - PREFETCH_THRESHOLD &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      fetchNextPage();
    }
  }, [virtualItems, rows.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // --- Keyboard cell navigation ---------------------------------------------
  const rowIndexById = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r, i) => m.set(r.id, i));
    return m;
  }, [rows]);

  const moveActive = useCallback(
    (dRow: number, dCol: number) => {
      setActiveCell((cur) => {
        if (!cur) {
          if (rows.length && columns.length)
            return { rowId: rows[0].id, colIndex: 0 };
          return cur;
        }
        const ri = rowIndexById.get(cur.rowId) ?? 0;
        const nextRi = Math.min(Math.max(ri + dRow, 0), rows.length - 1);
        const nextCol = Math.min(
          Math.max(cur.colIndex + dCol, 0),
          columns.length - 1,
        );
        if (dRow !== 0) virtualizer.scrollToIndex(nextRi, { align: "auto" });
        return { rowId: rows[nextRi]?.id ?? cur.rowId, colIndex: nextCol };
      });
    },
    [rows, columns.length, rowIndexById, virtualizer],
  );

  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if (editing) return; // the open editor owns keys.
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        moveActive(1, 0);
        break;
      case "ArrowUp":
        e.preventDefault();
        moveActive(-1, 0);
        break;
      case "ArrowLeft":
        e.preventDefault();
        moveActive(0, -1);
        break;
      case "ArrowRight":
      case "Tab":
        e.preventDefault();
        moveActive(0, 1);
        break;
      case "Enter":
      case "F2":
        if (activeCell && canEdit) {
          const prop = columns[activeCell.colIndex];
          if (prop) {
            e.preventDefault();
            onStartEdit(activeCell.rowId, activeCell.colIndex);
          }
        }
        break;
      case "Escape":
        setActiveCell(null);
        break;
      default:
        break;
    }
  };

  // --- Column resize / reorder ----------------------------------------------
  const handleResize = useCallback((propertyId: string, width: number) => {
    setWidths((prev) => ({ ...prev, [propertyId]: width }));
  }, []);

  const handleResizeEnd = useCallback(
    (propertyId: string, width: number) => {
      setWidths((prev) => ({ ...prev, [propertyId]: width }));
      if (!canEdit) return;
      updateView.mutate({
        viewId: view.id,
        config: {
          propertyWidths: {
            ...(view.config?.propertyWidths ?? {}),
            [propertyId]: width,
          },
        },
      });
    },
    [canEdit, updateView, view.id, view.config?.propertyWidths],
  );

  const handleReorderColumn = useCallback(
    (sourceId: string, targetId: string, edge: Edge) => {
      if (!canEdit) return;
      const order = orderedPropertyIds(base, view);
      const without = order.filter((id) => id !== sourceId);
      const targetIdx = without.indexOf(targetId);
      if (targetIdx < 0) return;
      const insertIndex = edge === "right" ? targetIdx + 1 : targetIdx;
      without.splice(insertIndex, 0, sourceId);

      const pos = without.indexOf(sourceId);
      const prevPos = pos > 0 ? propById.get(without[pos - 1])?.position ?? null : null;
      const nextPos =
        pos < without.length - 1
          ? propById.get(without[pos + 1])?.position ?? null
          : null;
      const position = safeKeyBetween(prevPos, nextPos);

      reorderProperty.mutate({ propertyId: sourceId, position });
      updateView.mutate({ viewId: view.id, config: { propertyOrder: without } });
    },
    [canEdit, base, view, propById, reorderProperty, updateView],
  );

  // --- Row reorder ----------------------------------------------------------
  const handleReorderRow = useCallback(
    (sourceRowId: string, targetRowId: string, edge: Edge) => {
      if (!canEdit || hasActiveSort) return;
      const without = rows.filter((r) => r.id !== sourceRowId);
      const targetIdx = without.findIndex((r) => r.id === targetRowId);
      if (targetIdx < 0) return;
      const insertIndex = edge === "bottom" ? targetIdx + 1 : targetIdx;
      const prevPos = insertIndex > 0 ? without[insertIndex - 1].position : null;
      const nextPos =
        insertIndex < without.length ? without[insertIndex].position : null;
      const position = safeKeyBetween(prevPos, nextPos);
      reorderRow.mutate({ rowId: sourceRowId, position });
    },
    [canEdit, hasActiveSort, rows, reorderRow],
  );

  // --- Add row / bulk delete ------------------------------------------------
  const handleAddRow = () => createRow.mutate({});

  const handleBulkDelete = () => {
    const ids = [...selected];
    if (ids.length === 0) return;
    deleteManyRows.mutate(
      { rowIds: ids },
      { onSuccess: () => setSelected(new Set()) },
    );
  };

  // --- Row-detail modal -----------------------------------------------------
  const [detailRow, setDetailRow] = useState<IBaseRow | null>(null);
  const handleSaveDetail = useCallback(
    (rowId: string, patch: Record<string, BaseCellValue>) => {
      updateRow.mutate({ rowId, cells: patch });
    },
    [updateRow],
  );

  // Keep the detail row in sync with the freshest cached row.
  const detailRowLive = useMemo(
    () => (detailRow ? rows.find((r) => r.id === detailRow.id) ?? detailRow : null),
    [detailRow, rows],
  );

  const gridId = useId();

  if (isLoading) {
    return (
      <Center h={embedded ? 160 : "40vh"}>
        <Loader size="sm" />
      </Center>
    );
  }

  const maxHeight = embedded ? 360 : "min(70vh, 720px)";

  return (
    <div className={styles.wrapper}>
      {canEdit && selected.size > 0 && (
        <div className={styles.selectionBar}>
          <Text size="sm" fw={500}>
            {t("{{count}} selected", { count: selected.size })}
          </Text>
          <Button
            size="compact-sm"
            color="red"
            variant="light"
            leftSection={<IconTrash size={14} />}
            loading={deleteManyRows.isPending}
            onClick={handleBulkDelete}
          >
            {t("Delete")}
          </Button>
          <Button
            size="compact-sm"
            variant="subtle"
            onClick={() => setSelected(new Set())}
          >
            {t("Clear")}
          </Button>
        </div>
      )}

      <div
        ref={scrollRef}
        className={styles.scroll}
        style={{ maxHeight }}
        tabIndex={0}
        role="grid"
        aria-label={view.name}
        aria-rowcount={rows.length}
        id={gridId}
        onKeyDown={onGridKeyDown}
      >
        {/* Header */}
        <div className={styles.header} style={{ width: bodyWidth }}>
          <div
            className={styles.gutter}
            style={{ width: GUTTER_WIDTH, height: HEADER_HEIGHT }}
          >
            {canEdit && (
              <Checkbox
                size="xs"
                checked={allSelected}
                indeterminate={someSelected}
                onChange={toggleSelectAll}
                aria-label={t("Select all rows")}
              />
            )}
          </div>
          {columns.map((property) => (
            <HeaderCell
              key={property.id}
              base={base}
              view={view}
              property={property}
              width={columnWidths[property.id]}
              contextId={contextId}
              canEdit={canEdit}
              onResize={handleResize}
              onResizeEnd={handleResizeEnd}
              onReorder={handleReorderColumn}
            />
          ))}
          {canEdit && (
            <div className={styles.addFieldHeader}>
              <FieldCreatePopover base={base} />
            </div>
          )}
        </div>

        {/* Virtualised body */}
        <div
          className={styles.body}
          style={{ height: virtualizer.getTotalSize(), width: bodyWidth }}
        >
          {virtualItems.map((vi) => {
            const row = rows[vi.index];
            if (!row) return null;
            const activeColIndex =
              activeCell?.rowId === row.id ? activeCell.colIndex : null;
            return (
              <DataRow
                key={row.id}
                row={row}
                displayIndex={vi.index + 1}
                top={vi.start}
                totalWidth={bodyWidth}
                columns={columns}
                widths={columnWidths}
                selected={selected.has(row.id)}
                selectable={canEdit}
                canReorder={canEdit && !hasActiveSort}
                contextId={contextId}
                dense={embedded}
                activeColIndex={activeColIndex}
                editingColIndex={editing ? activeColIndex : null}
                onToggleSelected={toggleSelected}
                onActivate={onActivate}
                onStartEdit={onStartEdit}
                onStopEdit={onStopEdit}
                onCommit={onCommit}
                onExpand={setDetailRow}
                onReorderRow={handleReorderRow}
              />
            );
          })}
        </div>

        {isFetchingNextPage && (
          <div className={styles.loadingRow}>{t("Loading more…")}</div>
        )}

        {/* Add-row affordance */}
        {canEdit && (
          <div
            className={styles.footerRow}
            role="button"
            tabIndex={-1}
            onClick={handleAddRow}
          >
            <ActionIcon
              size="xs"
              variant="subtle"
              component="div"
              aria-hidden
              loading={createRow.isPending}
            >
              <IconPlus size={14} />
            </ActionIcon>
            {t("New row")}
          </div>
        )}
      </div>

      {rows.length === 0 && !isLoading && (
        <Center py="lg">
          <Text c="dimmed" size="sm">
            {t("No rows yet.")}
          </Text>
        </Center>
      )}

      <RowDetailModal
        base={base}
        view={view}
        row={detailRowLive}
        canEdit={canEdit}
        onClose={() => setDetailRow(null)}
        onSave={handleSaveDetail}
      />
    </div>
  );
}
