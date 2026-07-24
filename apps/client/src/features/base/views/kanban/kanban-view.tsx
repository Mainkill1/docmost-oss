import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Loader, Menu, Text } from "@mantine/core";
import { IconEye, IconLayoutKanban } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  useCreateRowMutation,
  useUpdateRowMutation,
  useUpdateViewMutation,
} from "@/features/base/queries/use-base-mutations";
import { useBaseRows } from "@/features/base/queries/use-base-rows";
import type { BaseViewProps } from "@/features/base/registry/view-registry";
import type {
  BaseCellValue,
  IBaseProperty,
} from "@/features/base/types/base.types";
import { KanbanGroupByPicker } from "./kanban-group-by-picker";
import { KanbanLane } from "./kanban-lane";
import { NO_VALUE_LANE, type Edge } from "./kanban-dnd";
import {
  buildLanes,
  fullChoiceOrder,
  isGroupableProperty,
  resolveOrderedChoices,
} from "./kanban-model";
import styles from "./kanban.module.css";

/**
 * Kanban board view (Unit E).
 *
 * Lanes come from the select/status property named by
 * `view.config.groupByPropertyId`: its choices become columns (ordered by
 * `config.choiceOrder`, hidden via `config.hiddenChoiceIds`) plus a synthetic
 * "No value" lane for ungrouped rows. Dragging a card to another lane writes the
 * group property cell; dragging a lane header reorders `config.choiceOrder`.
 *
 * Rows are streamed through the keyset rows query; the board eagerly follows the
 * cursor to completion so every lane's membership + count is exact (kanban is an
 * all-rows presentation by nature).
 */

/** Which properties render on a card face, honouring the view's visibility
 *  config, excluding the title (primary) and group-by properties. */
function cardFaceProperties(
  properties: IBaseProperty[],
  view: BaseViewProps["view"],
  primaryId: string | undefined,
  groupById: string,
): IBaseProperty[] {
  const byId = new Map(properties.map((p) => [p.id, p]));
  const visible = view.config.visiblePropertyIds;
  const hidden = new Set(view.config.hiddenPropertyIds ?? []);
  const order = view.config.propertyOrder;

  let ordered: IBaseProperty[];
  if (order && order.length) {
    const seen = new Set<string>();
    ordered = [];
    for (const id of order) {
      const p = byId.get(id);
      if (p && !seen.has(id)) {
        ordered.push(p);
        seen.add(id);
      }
    }
    for (const p of properties) if (!seen.has(p.id)) ordered.push(p);
  } else {
    ordered = [...properties].sort((a, b) =>
      a.position < b.position ? -1 : a.position > b.position ? 1 : 0,
    );
  }

  return ordered.filter((p) => {
    if (p.id === primaryId || p.id === groupById) return false;
    if (visible && visible.length) return visible.includes(p.id);
    return !hidden.has(p.id);
  });
}

export function KanbanView({ base, view, embedded }: BaseViewProps) {
  const { t } = useTranslation();
  const contextIdRef = useRef<symbol>(Symbol("kanban-board"));
  const contextId = contextIdRef.current;

  const canEdit = base.permissions.canEdit;
  const groupById = view.config.groupByPropertyId;

  const groupProperty = useMemo(
    () =>
      groupById
        ? base.properties.find(
            (p) => p.id === groupById && isGroupableProperty(p),
          )
        : undefined,
    [base.properties, groupById],
  );

  const primaryProperty = useMemo(
    () => base.properties.find((p) => p.isPrimary),
    [base.properties],
  );

  const updateRow = useUpdateRowMutation(base.pageId);
  const createRow = useCreateRowMutation(base.pageId);
  const updateView = useUpdateViewMutation(base.pageId);

  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  // Keyset rows stream — baseline filter/sorts from the saved view.
  const {
    rows,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    isLoading,
  } = useBaseRows(base.pageId, {
    filter: view.config.filter,
    sorts: view.config.sorts,
    enabled: !!groupProperty,
  });

  // Follow the cursor to completion so lane membership + counts are exact.
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const ordered = useMemo(
    () => (groupProperty ? resolveOrderedChoices(groupProperty, view) : []),
    [groupProperty, view],
  );

  const { lanes, noValue } = useMemo(
    () =>
      groupProperty
        ? buildLanes(groupProperty, ordered, rows)
        : { lanes: [], noValue: { key: NO_VALUE_LANE, isNoValue: true, rows: [] } },
    [groupProperty, ordered, rows],
  );

  const hiddenChoices = useMemo(
    () => ordered.filter((o) => o.hidden),
    [ordered],
  );

  const faceProperties = useMemo(
    () =>
      groupProperty
        ? cardFaceProperties(
            base.properties,
            view,
            primaryProperty?.id,
            groupProperty.id,
          )
        : [],
    [base.properties, view, primaryProperty, groupProperty],
  );

  // --- handlers -----------------------------------------------------------

  const onToggleCollapse = useCallback((laneKey: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(laneKey)) next.delete(laneKey);
      else next.add(laneKey);
      return next;
    });
  }, []);

  const onDropCard = useCallback(
    (rowId: string, fromLane: string, toLane: string) => {
      if (!groupProperty || fromLane === toLane) return;
      const value: BaseCellValue =
        toLane === NO_VALUE_LANE ? null : toLane;
      updateRow.mutate({ rowId, cells: { [groupProperty.id]: value } });
    },
    [groupProperty, updateRow],
  );

  const onReorderLane = useCallback(
    (draggedChoiceId: string, targetChoiceId: string, edge: Edge) => {
      const order = fullChoiceOrder(ordered);
      const from = order.indexOf(draggedChoiceId);
      if (from === -1) return;
      order.splice(from, 1);
      let to = order.indexOf(targetChoiceId);
      if (to === -1) return;
      if (edge === "right") to += 1;
      order.splice(to, 0, draggedChoiceId);
      updateView.mutate({ viewId: view.id, config: { choiceOrder: order } });
    },
    [ordered, updateView, view.id],
  );

  const onHideLane = useCallback(
    (choiceId: string) => {
      const hidden = new Set(view.config.hiddenChoiceIds ?? []);
      hidden.add(choiceId);
      updateView.mutate({
        viewId: view.id,
        config: { hiddenChoiceIds: Array.from(hidden) },
      });
    },
    [view.config.hiddenChoiceIds, view.id, updateView],
  );

  const onUnhideLane = useCallback(
    (choiceId: string) => {
      const hidden = (view.config.hiddenChoiceIds ?? []).filter(
        (id) => id !== choiceId,
      );
      updateView.mutate({
        viewId: view.id,
        config: { hiddenChoiceIds: hidden },
      });
    },
    [view.config.hiddenChoiceIds, view.id, updateView],
  );

  const onAddCard = useCallback(
    (laneKey: string) => {
      if (!groupProperty) return;
      const cells: Record<string, BaseCellValue> =
        laneKey === NO_VALUE_LANE ? {} : { [groupProperty.id]: laneKey };
      createRow.mutate({ cells });
    },
    [groupProperty, createRow],
  );

  // --- empty state --------------------------------------------------------

  if (!groupProperty) {
    const hasGroupable = base.properties.some(isGroupableProperty);
    return (
      <div className={styles.empty}>
        <IconLayoutKanban size={40} stroke={1.5} />
        <Text fw={500}>{t("Group your cards into lanes")}</Text>
        <Text size="sm">
          {hasGroupable
            ? t("Choose a select or status field to group cards by.")
            : t(
                "Add a select or status field to this base, then group cards by it.",
              )}
        </Text>
        {hasGroupable && canEdit && <KanbanGroupByPicker base={base} view={view} />}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className={styles.empty}>
        <Loader size="sm" />
      </div>
    );
  }

  return (
    <div className={styles.board + (embedded ? " " + styles.embedded : "")}>
      {lanes.map((lane) => (
        <KanbanLane
          key={lane.key}
          lane={lane}
          contextId={contextId}
          titleProperty={primaryProperty}
          faceProperties={faceProperties}
          canEdit={canEdit}
          collapsed={collapsed.has(lane.key)}
          onToggleCollapse={onToggleCollapse}
          onDropCard={onDropCard}
          onReorderLane={onReorderLane}
          onHideLane={onHideLane}
          onAddCard={onAddCard}
        />
      ))}

      <KanbanLane
        key={noValue.key}
        lane={noValue}
        contextId={contextId}
        titleProperty={primaryProperty}
        faceProperties={faceProperties}
        canEdit={canEdit}
        collapsed={collapsed.has(noValue.key)}
        onToggleCollapse={onToggleCollapse}
        onDropCard={onDropCard}
        onReorderLane={onReorderLane}
        onHideLane={onHideLane}
        onAddCard={onAddCard}
      />

      {canEdit && hiddenChoices.length > 0 && (
        <Menu position="bottom-start" withinPortal>
          <Menu.Target>
            <Button
              variant="subtle"
              size="xs"
              color="gray"
              leftSection={<IconEye size={16} />}
            >
              {t("Hidden lanes")} ({hiddenChoices.length})
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>{t("Show lane")}</Menu.Label>
            {hiddenChoices.map((o) => (
              <Menu.Item
                key={o.choice.id}
                onClick={() => onUnhideLane(o.choice.id)}
              >
                {o.choice.name}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      )}
    </div>
  );
}
