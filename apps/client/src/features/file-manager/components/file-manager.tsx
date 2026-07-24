/**
 * ============================================================================
 * FileManager shell  (PARTIAL / FRAMEWORK)
 * ----------------------------------------------------------------------------
 * The composition root: breadcrumb path nav + toolbar + main pane + details
 * panel, all driven by `useFileManager`. It owns the shared selection model and
 * the keyboard controller (so grid column count can hop full rows) and wires
 * open/delete/preview intents between pane, controller, and details panel.
 *
 * Not mounted on any route yet (by design — this is a framework). Host it by
 * rendering <FileManager scope={{ pageId }} /> where a full-file browser is
 * wanted. See README-file-manager.md.
 * ============================================================================
 */

import { useCallback, useMemo, useState } from "react";
import { Box, Group, Paper, Stack } from "@mantine/core";
import { FileManagerBreadcrumbs } from "./file-manager-breadcrumbs";
import { FileManagerToolbar } from "./file-manager-toolbar";
import { FileManagerPane } from "./file-manager-pane";
import { FileDetailsPanel } from "./file-details-panel";
import { useSelectionModel } from "../hooks/use-selection-model";
import { useFileManagerKeyboard } from "../hooks/use-file-manager-keyboard";
import { useFileManager } from "../hooks/use-file-manager";
import {
  isFile,
  isFolder,
  type FileManagerNode,
  type FileManagerScope,
} from "../types/file-manager.types";

export interface FileManagerProps {
  scope: FileManagerScope;
  readOnly?: boolean;
  /** Show the right-hand details/preview panel. Default true. */
  showDetails?: boolean;
  /** Fixed height for the shell; defaults to filling its parent. */
  height?: number | string;
}

export function FileManager({
  scope,
  readOnly = false,
  showDetails = true,
  height = "100%",
}: FileManagerProps) {
  const fm = useFileManager({ scope, readOnly });
  const [columns, setColumns] = useState(1);
  const selection = useSelectionModel(fm.orderedIds);

  const nodeById = useMemo(() => {
    const m = new Map<string, FileManagerNode>();
    fm.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [fm.nodes]);

  const requestDelete = useCallback(
    (ids: string[]) => {
      const targets = ids
        .map((id) => nodeById.get(id))
        .filter((n): n is FileManagerNode => !!n);
      void fm.deleteNodes(targets);
    },
    [fm, nodeById],
  );

  const openById = useCallback(
    (id: string) => {
      const node = nodeById.get(id);
      if (!node) return;
      if (isFolder(node)) fm.openFolder(node.id);
      else fm.setDetailNode(node);
    },
    [fm, nodeById],
  );

  const { onKeyDown } = useFileManagerKeyboard({
    orderedIds: fm.orderedIds,
    selection,
    columns: fm.viewMode === "grid" ? columns : 1,
    onOpen: openById,
    onDeleteRequest: requestDelete,
  });

  return (
    <Stack gap="xs" h={height} style={{ minHeight: 0 }}>
      <Group justify="space-between" px="xs" pt="xs">
        <FileManagerBreadcrumbs crumbs={fm.crumbs} onNavigate={fm.goToCrumb} />
      </Group>

      <Box px="xs">
        <FileManagerToolbar
          viewMode={fm.viewMode}
          onViewModeChange={fm.setViewMode}
          sort={fm.sort}
          onSortChange={fm.setSort}
          filter={fm.filter}
          onFilterChange={fm.setFilter}
          onUpload={(files) => void fm.uploadFiles(files)}
          onCreateFolder={undefined /* TODO: enable when server folders land */}
          readOnly={readOnly}
          busy={fm.isBusy}
        />
      </Box>

      <Group gap={0} align="stretch" style={{ flex: 1, minHeight: 0 }} wrap="nowrap">
        <Box style={{ flex: 1, minWidth: 0 }}>
          <FileManagerPane
            nodes={fm.nodes}
            viewMode={fm.viewMode}
            isLoading={fm.isLoading}
            isError={fm.isError}
            selection={selection}
            onKeyDown={onKeyDown}
            onColumnsChange={setColumns}
            onOpenFolder={fm.openFolder}
            onOpenFile={(node) => {
              selection.selectOnly(node.id);
              fm.setDetailNode(node);
            }}
          />
        </Box>

        {showDetails && fm.detailNode && (
          <Paper
            withBorder
            radius={0}
            style={{ width: 300, flexShrink: 0, borderRight: 0, borderTop: 0, borderBottom: 0 }}
          >
            <FileDetailsPanel
              node={fm.detailNode}
              onClose={() => fm.setDetailNode(null)}
              onDownload={(n) => isFile(n) && fm.downloadFile(n)}
              onCopyLink={(n) => isFile(n) && void fm.copyLink(n)}
            />
          </Paper>
        )}
      </Group>
    </Stack>
  );
}
