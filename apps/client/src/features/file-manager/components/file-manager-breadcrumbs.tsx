/**
 * Path navigator — renders the mixed page/folder stack as clickable crumbs.
 * Folder crumbs double as drop targets so a dragged node can be moved "up" into
 * an ancestor folder (or, at the root crumb, out to the current root).
 */

import { useState, useEffect } from "react";
import { Anchor, Breadcrumbs, Group, Text } from "@mantine/core";
import {
  IconChevronRight,
  IconFileDescription,
  IconFolder,
  IconHome,
} from "@tabler/icons-react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { FILE_NODE_DRAG_TYPE } from "../hooks/use-file-node-dnd";
import type { FileManagerCrumb } from "../types/file-manager.types";

function CrumbIcon({ kind }: { kind: FileManagerCrumb["kind"] }) {
  if (kind === "root") return <IconHome size={13} />;
  if (kind === "page") return <IconFileDescription size={13} />;
  return <IconFolder size={13} />;
}

function CrumbTarget({
  crumb,
  isLast,
  onNavigate,
  onDropMove,
}: {
  crumb: FileManagerCrumb;
  isLast: boolean;
  onNavigate: (id: string) => void;
  onDropMove?: (draggedNodeId: string, targetFolderId: string | null) => void;
}) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [isOver, setIsOver] = useState(false);
  // Root and folder crumbs accept drops (move to that folder / to the root).
  const dropFolderId =
    crumb.kind === "folder" ? crumb.folderId ?? null : crumb.kind === "root" ? null : undefined;

  useEffect(() => {
    if (!el || dropFolderId === undefined || !onDropMove) return;
    return combine(
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) => source.data.type === FILE_NODE_DRAG_TYPE,
        onDragEnter: () => setIsOver(true),
        onDragLeave: () => setIsOver(false),
        onDrop: ({ source }) => {
          setIsOver(false);
          const draggedId = source.data.nodeId;
          if (typeof draggedId === "string") onDropMove(draggedId, dropFolderId);
        },
      }),
    );
  }, [el, dropFolderId, onDropMove]);

  const content = (
    <Group
      ref={setEl}
      gap={4}
      wrap="nowrap"
      style={{
        borderRadius: 4,
        paddingInline: 4,
        boxShadow: isOver ? "inset 0 0 0 2px var(--mantine-color-blue-5)" : undefined,
      }}
    >
      <CrumbIcon kind={crumb.kind} />
      {isLast ? (
        <Text size="sm" fw={600}>
          {crumb.name}
        </Text>
      ) : (
        <Anchor size="sm" c="dimmed" onClick={() => onNavigate(crumb.id)}>
          {crumb.name}
        </Anchor>
      )}
    </Group>
  );
  return content;
}

export function FileManagerBreadcrumbs({
  crumbs,
  onNavigate,
  onDropMove,
}: {
  crumbs: FileManagerCrumb[];
  onNavigate: (id: string) => void;
  onDropMove?: (draggedNodeId: string, targetFolderId: string | null) => void;
}) {
  return (
    <Breadcrumbs
      separator={<IconChevronRight size={14} color="var(--mantine-color-dimmed)" />}
      styles={{ separator: { marginInline: 4 } }}
    >
      {crumbs.map((crumb, i) => (
        <CrumbTarget
          key={crumb.id}
          crumb={crumb}
          isLast={i === crumbs.length - 1}
          onNavigate={onNavigate}
          onDropMove={onDropMove}
        />
      ))}
    </Breadcrumbs>
  );
}
