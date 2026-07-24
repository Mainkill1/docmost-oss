/**
 * Per-node action menu — shared by the list rows and grid tiles. Opens on
 * right-click (context menu) or via the ⋯ trigger. Actions are gated by the
 * node kind (pages aren't rename/move/delete targets here) and `canManage`.
 */

import { Menu } from "@mantine/core";
import {
  IconCopy,
  IconDownload,
  IconFolderSymlink,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type { FileNodeActions } from "./file-view-props";
import {
  isFile,
  isPage,
  type FileManagerNode,
} from "../types/file-manager.types";

export function FileNodeMenuItems({
  node,
  actions,
}: {
  node: FileManagerNode;
  actions: FileNodeActions;
}) {
  const { t } = useTranslation();
  const file = isFile(node) ? node : null;
  const manageable = actions.canManage && !isPage(node);

  return (
    <>
      {file && actions.onDownload && (
        <Menu.Item
          leftSection={<IconDownload size={16} />}
          onClick={() => actions.onDownload?.(file)}
        >
          {t("Download")}
        </Menu.Item>
      )}
      {file && actions.onCopyLink && (
        <Menu.Item
          leftSection={<IconCopy size={16} />}
          onClick={() => actions.onCopyLink?.(file)}
        >
          {t("Copy link")}
        </Menu.Item>
      )}
      {manageable && actions.onRename && (
        <Menu.Item
          leftSection={<IconPencil size={16} />}
          onClick={() => actions.onRename?.(node)}
        >
          {t("Rename")}
        </Menu.Item>
      )}
      {manageable && actions.onMove && (
        <Menu.Item
          leftSection={<IconFolderSymlink size={16} />}
          onClick={() => actions.onMove?.(node)}
        >
          {t("Move to…")}
        </Menu.Item>
      )}
      {manageable && actions.onDelete && (
        <Menu.Item
          color="red"
          leftSection={<IconTrash size={16} />}
          onClick={() => actions.onDelete?.(node)}
        >
          {t("Delete")}
        </Menu.Item>
      )}
    </>
  );
}
