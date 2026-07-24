/**
 * file-manager — public surface (PARTIAL / FRAMEWORK).
 * See README-file-manager.md for architecture, wired-vs-TODO, and the
 * eng-2026-134 port list.
 */

// shell + views
export { FileManager } from "./components/file-manager";
export type { FileManagerProps } from "./components/file-manager";
export { FileManagerPane } from "./components/file-manager-pane";
export { FileManagerToolbar } from "./components/file-manager-toolbar";
export { FileManagerBreadcrumbs } from "./components/file-manager-breadcrumbs";
export { FileDetailsPanel } from "./components/file-details-panel";
export { FileIcon } from "./components/file-icon";

// hooks
export { useFileManager } from "./hooks/use-file-manager";
export type {
  UseFileManagerOptions,
  FileManagerController,
} from "./hooks/use-file-manager";
export { useSelectionModel } from "./hooks/use-selection-model";
export type { SelectionModel } from "./hooks/use-selection-model";
export { useFileManagerKeyboard } from "./hooks/use-file-manager-keyboard";

// extensibility seam
export {
  registerPreviewProvider,
  getPreviewProvider,
  hasPreviewProvider,
  getAllPreviewProviders,
} from "./registry/preview-registry";
export type { PreviewProvider, PreviewProps } from "./registry/preview-registry";
export { registerDefaultPreviews } from "./registry/default-previews";

// data layer
export * from "./types/file-manager.types";
export * from "./folder-contract";
export {
  buildNodes,
  buildNodesFromBrowser,
  browserFileToNode,
  toFileNode,
  classifyAttachment,
} from "./adapters/attachment-adapter";
