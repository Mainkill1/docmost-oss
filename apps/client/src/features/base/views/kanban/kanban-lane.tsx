import { useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Badge,
  Group,
  Menu,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconChevronDown,
  IconChevronRight,
  IconDots,
  IconEyeOff,
  IconPlus,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  draggable,
  dropTargetForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import {
  attachClosestEdge,
  extractClosestEdge,
} from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import type { IBaseProperty, IBaseRow } from "@/features/base/types/base.types";
import { KanbanCard } from "./kanban-card";
import {
  KANBAN_CARD,
  KANBAN_LANE,
  NO_VALUE_LANE,
  isCardDragData,
  isLaneDragData,
  type CardDropTargetData,
  type Edge,
  type LaneDragData,
  type LaneDropTargetData,
} from "./kanban-dnd";
import type { Lane } from "./kanban-model";
import styles from "./kanban.module.css";

interface KanbanLaneProps {
  lane: Lane;
  contextId: symbol;
  titleProperty?: IBaseProperty;
  faceProperties: IBaseProperty[];
  canEdit: boolean;
  collapsed: boolean;
  onToggleCollapse: (laneKey: string) => void;
  onDropCard: (rowId: string, fromLane: string, toLane: string) => void;
  onReorderLane: (draggedChoiceId: string, targetChoiceId: string, edge: Edge) => void;
  onHideLane: (choiceId: string) => void;
  onAddCard: (laneKey: string) => void;
  onOpenRow?: (row: IBaseRow) => void;
}

export function KanbanLane({
  lane,
  contextId,
  titleProperty,
  faceProperties,
  canEdit,
  collapsed,
  onToggleCollapse,
  onDropCard,
  onReorderLane,
  onHideLane,
  onAddCard,
  onOpenRow,
}: KanbanLaneProps) {
  const { t } = useTranslation();
  const headerRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [laneDragging, setLaneDragging] = useState(false);
  const [cardOver, setCardOver] = useState(false);
  const [edge, setEdge] = useState<Edge | null>(null);

  const isNoValue = lane.isNoValue;
  const choiceId = lane.choice?.id;
  const laneColor = lane.choice?.color;
  const laneName = isNoValue
    ? t("No value")
    : lane.choice?.name ?? t("Untitled");

  // Lane header: draggable (column reorder) + drop target for other lanes.
  useEffect(() => {
    const el = headerRef.current;
    if (!el || isNoValue || !choiceId) return;
    const cleanups: Array<() => void> = [];
    if (canEdit && !collapsed) {
      cleanups.push(
        draggable({
          element: el,
          getInitialData: (): LaneDragData => ({
            kind: KANBAN_LANE,
            contextId,
            choiceId,
          }),
          onDragStart: () => setLaneDragging(true),
          onDrop: () => setLaneDragging(false),
        }),
      );
    }
    cleanups.push(
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) =>
          isLaneDragData(source.data) &&
          source.data.contextId === contextId &&
          source.data.choiceId !== choiceId,
        getData: ({ input, element }) => {
          const data: LaneDropTargetData = {
            kind: KANBAN_LANE,
            contextId,
            choiceId,
          };
          return attachClosestEdge(data, {
            input,
            element,
            allowedEdges: ["left", "right"],
          });
        },
        onDrag: ({ self }) => setEdge(extractClosestEdge(self.data)),
        onDragLeave: () => setEdge(null),
        onDrop: ({ source, self }) => {
          setEdge(null);
          if (!isLaneDragData(source.data)) return;
          const e = extractClosestEdge(self.data);
          if (!e) return;
          onReorderLane(source.data.choiceId, choiceId, e);
        },
      }),
    );
    return combine(...cleanups);
  }, [choiceId, isNoValue, canEdit, collapsed, contextId, onReorderLane]);

  // Lane body: drop target for cards (writes group property on drop).
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    return dropTargetForElements({
      element: el,
      canDrop: ({ source }) =>
        isCardDragData(source.data) && source.data.contextId === contextId,
      getData: (): CardDropTargetData => ({
        kind: KANBAN_CARD,
        contextId,
        laneChoiceId: isNoValue ? NO_VALUE_LANE : (choiceId as string),
      }),
      onDragEnter: () => setCardOver(true),
      onDragLeave: () => setCardOver(false),
      onDrop: ({ source }) => {
        setCardOver(false);
        if (!isCardDragData(source.data)) return;
        const toLane = isNoValue ? NO_VALUE_LANE : (choiceId as string);
        onDropCard(source.data.rowId, source.data.fromLane, toLane);
      },
    });
  }, [choiceId, isNoValue, contextId, onDropCard]);

  if (collapsed) {
    return (
      <div className={styles.lane + " " + styles.laneCollapsed}>
        <div
          className={styles.laneHeader + " " + styles.laneHeaderCollapsed}
          onClick={() => onToggleCollapse(lane.key)}
          role="button"
          tabIndex={0}
        >
          <IconChevronRight size={16} />
          <Text size="sm" fw={500} truncate>
            {laneName}
          </Text>
          <Badge size="sm" variant="light" color={laneColor}>
            {lane.rows.length}
          </Badge>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        styles.lane +
        (laneDragging ? " " + styles.laneDragging : "") +
        (edge === "left" ? " " + styles.laneEdgeLeft : "") +
        (edge === "right" ? " " + styles.laneEdgeRight : "")
      }
    >
      <div ref={headerRef} className={styles.laneHeader}>
        <ActionIcon
          variant="subtle"
          size="sm"
          color="gray"
          onClick={() => onToggleCollapse(lane.key)}
          aria-label={t("Collapse")}
        >
          <IconChevronDown size={16} />
        </ActionIcon>
        <Group gap={6} style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={500} truncate c={laneColor ? undefined : "dimmed"}>
            {laneName}
          </Text>
          <Badge size="sm" variant="light" color={laneColor}>
            {lane.rows.length}
          </Badge>
        </Group>
        {canEdit && (
          <Tooltip label={t("Add card")} withArrow>
            <ActionIcon
              variant="subtle"
              size="sm"
              color="gray"
              onClick={() => onAddCard(lane.key)}
              aria-label={t("Add card")}
            >
              <IconPlus size={16} />
            </ActionIcon>
          </Tooltip>
        )}
        {canEdit && !isNoValue && choiceId && (
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon
                variant="subtle"
                size="sm"
                color="gray"
                aria-label={t("Lane options")}
              >
                <IconDots size={16} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                leftSection={<IconEyeOff size={14} />}
                onClick={() => onHideLane(choiceId)}
              >
                {t("Hide lane")}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        )}
      </div>

      <div
        ref={bodyRef}
        className={styles.laneBody + (cardOver ? " " + styles.laneBodyOver : "")}
      >
        {lane.rows.map((row) => (
          <KanbanCard
            key={row.id}
            row={row}
            laneKey={lane.key}
            contextId={contextId}
            titleProperty={titleProperty}
            faceProperties={faceProperties}
            canDrag={canEdit}
            onOpen={onOpenRow}
          />
        ))}
        {canEdit && (
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            onClick={() => onAddCard(lane.key)}
            aria-label={t("Add card")}
            style={{ alignSelf: "flex-start" }}
          >
            <IconPlus size={16} />
          </ActionIcon>
        )}
      </div>
    </div>
  );
}
