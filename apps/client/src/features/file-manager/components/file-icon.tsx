/**
 * File/folder icon resolver — maps a node to a Tabler icon + accent color.
 * Kept tiny and dependency-light so views can render thousands of rows cheaply.
 */

import {
  IconFile,
  IconFileText,
  IconFileTypePdf,
  IconFileZip,
  IconFolder,
  IconFileDescription,
  IconMusic,
  IconPhoto,
  IconVideo,
  type IconProps,
} from "@tabler/icons-react";
import type { ComponentType } from "react";
import {
  isFolder,
  isPage,
  type FileManagerNode,
  type FileTypeGroup,
} from "../types/file-manager.types";

const TYPE_ICON: Record<FileTypeGroup, ComponentType<IconProps>> = {
  image: IconPhoto,
  video: IconVideo,
  audio: IconMusic,
  pdf: IconFileTypePdf,
  document: IconFileText,
  text: IconFileText,
  archive: IconFileZip,
  file: IconFile,
};

const TYPE_COLOR: Record<FileTypeGroup, string> = {
  image: "var(--mantine-color-grape-6)",
  video: "var(--mantine-color-indigo-6)",
  audio: "var(--mantine-color-teal-6)",
  pdf: "var(--mantine-color-red-6)",
  document: "var(--mantine-color-blue-6)",
  text: "var(--mantine-color-blue-6)",
  archive: "var(--mantine-color-orange-6)",
  file: "var(--mantine-color-gray-6)",
};

export function FileIcon({
  node,
  size = 20,
}: {
  node: FileManagerNode;
  size?: number;
}) {
  if (isPage(node)) {
    return <IconFileDescription size={size} color="var(--mantine-color-blue-6)" />;
  }
  if (isFolder(node)) {
    return <IconFolder size={size} color="var(--mantine-color-yellow-6)" />;
  }
  const Icon = TYPE_ICON[node.typeGroup] ?? IconFile;
  return <Icon size={size} color={TYPE_COLOR[node.typeGroup]} />;
}
