import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Group,
  Loader,
  NumberInput,
  Popover,
  ScrollArea,
  Select,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconFile,
  IconFolderOpen,
  IconRefresh,
  IconSettings,
  IconUpload,
} from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import clsx from "clsx";
import { IPageAttachment } from "@/features/attachments/services/page-attachment-service";
import {
  useLogAttachmentActionMutation,
  usePageAttachmentsQuery,
} from "@/features/attachments/queries/page-attachment-query";
import { uploadFile } from "@/features/page/services/page-service";
import { formatBytes } from "@/lib";
import { getFileUrl } from "@/lib/config";
import { useClipboard } from "@/hooks/use-clipboard";
import { withCurrentEmbedParam } from "@/features/page/page.utils";
import classes from "./page-file-browser-view.module.css";

type SortBy =
  | "name"
  | "createdAt"
  | "updatedAt"
  | "size"
  | "type"
  | "directory";
type SortDirection = "asc" | "desc";

const IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".bmp",
  ".svg",
];

function fileUrl(file: IPageAttachment) {
  return getFileUrl(
    `/api/files/${file.id}/${encodeURIComponent(file.fileName)}`,
  );
}

function isImageFile(file: IPageAttachment) {
  return (
    file.isImage ||
    file.directory === "Attached-Images" ||
    file.mimeType?.toLowerCase().startsWith("image/") ||
    IMAGE_EXTENSIONS.includes(file.fileExt?.toLowerCase() ?? "")
  );
}

function fileDirectory(file: IPageAttachment) {
  return isImageFile(file) ? "Attached-Images" : file.directory || "Files";
}

function splitPatterns(value?: string) {
  return (value || "*")
    .split(/[\n,;]+/)
    .map((pattern) => pattern.trim())
    .filter(Boolean);
}

function escapeRegex(value: string) {
  return value.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&");
}

function patternToRegex(pattern: string) {
  const hasGlob = pattern.includes("*") || pattern.includes("?");
  const regex = escapeRegex(pattern)
    .replace(/\\\*/g, ".*")
    .replace(/\\\?/g, ".");
  return new RegExp(hasGlob ? `^${regex}$` : regex, "i");
}

function fileTargets(file: IPageAttachment) {
  const extension = (file.fileExt || "").replace(/^\./, "");
  const directory = fileDirectory(file);
  return [
    file.fileName,
    file.fileExt,
    extension,
    extension ? `.${extension}` : "",
    file.mimeType,
    file.type,
    directory,
    `${directory}/${file.fileName}`,
  ].filter(Boolean);
}

function matchesPattern(file: IPageAttachment, rawPattern: string) {
  const pattern = rawPattern.startsWith("!")
    ? rawPattern.slice(1).trim()
    : rawPattern;
  if (!pattern || pattern === "*") return true;
  const regex = patternToRegex(pattern);
  return fileTargets(file).some((target) => regex.test(target));
}

function matchesFilters(file: IPageAttachment, filters: string) {
  const patterns = splitPatterns(filters);
  const positive = patterns.filter((pattern) => !pattern.startsWith("!"));
  const negative = patterns.filter((pattern) => pattern.startsWith("!"));
  const included =
    positive.length === 0 ||
    positive.some((pattern) => matchesPattern(file, pattern));
  const excluded = negative.some((pattern) => matchesPattern(file, pattern));
  return included && !excluded;
}

function matchesDirectory(file: IPageAttachment, directoryFilter: string) {
  if (!directoryFilter || directoryFilter === "all") return true;
  return fileDirectory(file).toLowerCase() === directoryFilter.toLowerCase();
}

function sortValue(file: IPageAttachment, sortBy: SortBy) {
  if (sortBy === "createdAt") return new Date(file.createdAt).getTime();
  if (sortBy === "updatedAt") return new Date(file.updatedAt).getTime();
  if (sortBy === "size") return Number(file.fileSize) || 0;
  if (sortBy === "type") return file.fileExt || file.mimeType || "";
  if (sortBy === "directory") return fileDirectory(file);
  return file.fileName;
}

function sortFiles(
  files: IPageAttachment[],
  sortBy: SortBy,
  direction: SortDirection,
) {
  const multiplier = direction === "desc" ? -1 : 1;
  return [...files].sort((a, b) => {
    const left = sortValue(a, sortBy);
    const right = sortValue(b, sortBy);
    if (typeof left === "number" && typeof right === "number") {
      return (left - right) * multiplier;
    }
    return (
      String(left).localeCompare(String(right), undefined, {
        numeric: true,
        sensitivity: "base",
      }) * multiplier
    );
  });
}

function formatDate(value?: string | Date | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString();
}

export default function PageFileBrowserView(props: NodeViewProps) {
  const { editor, node, selected, updateAttributes } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pageSlug, spaceSlug } = useParams();
  const clipboard = useClipboard();
  const logAction = useLogAttachmentActionMutation();
  const inputRef = useRef<HTMLInputElement>(null);

  //@ts-ignore
  const pageId = editor.storage?.pageId as string | undefined;
  const attachments = usePageAttachmentsQuery(pageId);
  const [uploading, setUploading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const attrs = node.attrs;
  const [title, setTitle] = useState(attrs.title || "Attached files");
  const [filters, setFilters] = useState(attrs.filters || "*");
  const [localCollapsed, setLocalCollapsed] = useState(
    attrs.collapsed === true,
  );

  const directoryFilter = attrs.directoryFilter || "all";
  const sortBy = (attrs.sortBy || "name") as SortBy;
  const sortDirection = (attrs.sortDirection || "asc") as SortDirection;
  const maxItems = Number(attrs.maxItems) || 0;
  const showSize = attrs.showSize !== false;
  const showType = attrs.showType !== false;
  const showDate = attrs.showDate === true;
  const showDirectory = attrs.showDirectory !== false;
  const collapsed = editor.isEditable
    ? attrs.collapsed === true
    : localCollapsed;

  useEffect(() => {
    setTitle(attrs.title || "Attached files");
    setFilters(attrs.filters || "*");
    setLocalCollapsed(attrs.collapsed === true);
  }, [attrs.collapsed, attrs.filters, attrs.title]);

  const files = attachments.data?.items ?? [];
  const filteredFiles = useMemo(() => {
    const matching = files.filter(
      (file) =>
        matchesDirectory(file, directoryFilter) &&
        matchesFilters(file, filters),
    );
    const sorted = sortFiles(matching, sortBy, sortDirection);
    return maxItems > 0 ? sorted.slice(0, maxItems) : sorted;
  }, [directoryFilter, files, filters, maxItems, sortBy, sortDirection]);

  const commitTitle = () =>
    updateAttributes({ title: title.trim() || "Attached files" });
  const commitFilters = () =>
    updateAttributes({ filters: filters.trim() || "*" });
  const closeSettings = () => {
    commitTitle();
    commitFilters();
    setSettingsOpen(false);
  };

  const toggleCollapsed = () => {
    const next = !collapsed;
    setLocalCollapsed(next);
    if (editor.isEditable) {
      updateAttributes({ collapsed: next });
    }
  };

  const openFilesPage = () => {
    if (spaceSlug && pageSlug) {
      navigate(withCurrentEmbedParam(`/s/${spaceSlug}/p/${pageSlug}/files`));
    }
  };

  const openUpload = () => inputRef.current?.click();

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList?.length || !pageId) return;
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        await uploadFile(file, pageId);
      }
      notifications.show({ message: t("File uploaded") });
      await attachments.refetch();
    } catch (err: any) {
      notifications.show({
        color: "red",
        message: err?.response?.data?.message || t("Failed to upload file"),
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const downloadFile = (file: IPageAttachment) => {
    logAction.mutate({ attachmentId: file.id, action: "download" });
    window.open(fileUrl(file), "_blank", "noopener,noreferrer");
  };

  const copyLink = (file: IPageAttachment) => {
    logAction.mutate({ attachmentId: file.id, action: "copy-link" });
    clipboard.copy(fileUrl(file));
    notifications.show({ message: t("Link copied") });
  };

  return (
    <NodeViewWrapper contentEditable={false}>
      <div
        className={clsx(classes.browser, {
          [classes.browserSelected]: selected,
        })}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(event) => handleUpload(event.currentTarget.files)}
        />

        <Group
          className={clsx(classes.header, {
            [classes.collapsedHeader]: collapsed,
          })}
          justify="space-between"
          wrap="nowrap"
          data-drag-handle
        >
          <Group gap="xs" wrap="nowrap" className={classes.fileMain}>
            <IconFolderOpen size={20} style={{ flexShrink: 0 }} />
            <Text fw={600} truncate>
              {title || t("Attached files")}
            </Text>
            <Badge variant="light" color="gray">
              {filteredFiles.length}
              {files.length !== filteredFiles.length
                ? ` / ${files.length}`
                : ""}
            </Badge>
            {filters && filters.trim() !== "*" && (
              <Badge
                variant="outline"
                color="gray"
                className={classes.filterBadge}
                title={filters}
              >
                <Text size="xs" truncate>
                  {filters}
                </Text>
              </Badge>
            )}
          </Group>

          <Group gap={4} wrap="nowrap">
            <Tooltip label={collapsed ? t("Expand") : t("Collapse")} withArrow>
              <ActionIcon
                variant="subtle"
                color="dark"
                onClick={toggleCollapsed}
                aria-label={collapsed ? t("Expand") : t("Collapse")}
              >
                {collapsed ? (
                  <IconChevronRight size={18} />
                ) : (
                  <IconChevronDown size={18} />
                )}
              </ActionIcon>
            </Tooltip>
            <Tooltip label={t("Refresh")} withArrow>
              <ActionIcon
                variant="subtle"
                color="dark"
                onClick={() => attachments.refetch()}
                disabled={attachments.isFetching}
                aria-label={t("Refresh")}
              >
                {attachments.isFetching ? (
                  <Loader size={16} />
                ) : (
                  <IconRefresh size={18} />
                )}
              </ActionIcon>
            </Tooltip>
            {editor.isEditable && (
              <Tooltip label={t("Upload")} withArrow>
                <ActionIcon
                  variant="subtle"
                  color="dark"
                  onClick={openUpload}
                  loading={uploading}
                  aria-label={t("Upload")}
                >
                  <IconUpload size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            {editor.isEditable && (
              <Popover
                opened={settingsOpen}
                onChange={(opened) =>
                  opened ? setSettingsOpen(true) : closeSettings()
                }
                width={460}
                position="bottom-end"
                shadow="md"
                withArrow
                withinPortal
              >
                <Popover.Target>
                  <Tooltip label={t("File browser settings")} withArrow>
                    <ActionIcon
                      variant="subtle"
                      color="dark"
                      onClick={() => setSettingsOpen((open) => !open)}
                      aria-label={t("File browser settings")}
                    >
                      <IconSettings size={18} />
                    </ActionIcon>
                  </Tooltip>
                </Popover.Target>
                <Popover.Dropdown>
                  <Stack gap="sm" className={classes.settings}>
                    <Group grow align="flex-end">
                      <TextInput
                        label={t("Title")}
                        value={title}
                        onChange={(event) =>
                          setTitle(event.currentTarget.value)
                        }
                        onBlur={commitTitle}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") commitTitle();
                        }}
                      />
                      <TextInput
                        label={t("Filter")}
                        value={filters}
                        placeholder="*.mp3, Sample2-*, !*.tmp"
                        onChange={(event) =>
                          setFilters(event.currentTarget.value)
                        }
                        onBlur={commitFilters}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") commitFilters();
                        }}
                      />
                    </Group>

                    <Group align="flex-end" gap="xs">
                      <Select
                        label={t("Folder")}
                        value={directoryFilter}
                        data={[
                          { value: "all", label: t("All") },
                          { value: "Files", label: t("Files") },
                          {
                            value: "Attached-Images",
                            label: t("Attached-Images"),
                          },
                        ]}
                        onChange={(value) =>
                          updateAttributes({ directoryFilter: value || "all" })
                        }
                        w={142}
                      />
                      <Select
                        label={t("Sort")}
                        value={sortBy}
                        data={[
                          { value: "name", label: t("Name") },
                          { value: "createdAt", label: t("Uploaded") },
                          { value: "updatedAt", label: t("Updated") },
                          { value: "size", label: t("Size") },
                          { value: "type", label: t("Type") },
                          { value: "directory", label: t("Folder") },
                        ]}
                        onChange={(value) =>
                          updateAttributes({ sortBy: value || "name" })
                        }
                        w={142}
                      />
                      <Select
                        label={t("Order")}
                        value={sortDirection}
                        data={[
                          { value: "asc", label: t("Ascending") },
                          { value: "desc", label: t("Descending") },
                        ]}
                        onChange={(value) =>
                          updateAttributes({ sortDirection: value || "asc" })
                        }
                        w={142}
                      />
                    </Group>

                    <Group align="flex-end" justify="space-between">
                      <NumberInput
                        label={t("Limit")}
                        min={0}
                        value={maxItems}
                        onChange={(value) =>
                          updateAttributes({
                            maxItems:
                              typeof value === "number" &&
                              Number.isFinite(value)
                                ? Math.max(0, Math.floor(value))
                                : 0,
                          })
                        }
                        w={112}
                      />
                      <Group gap="md">
                        <Checkbox
                          label={t("Size")}
                          checked={showSize}
                          onChange={(event) =>
                            updateAttributes({
                              showSize: event.currentTarget.checked,
                            })
                          }
                        />
                        <Checkbox
                          label={t("Type")}
                          checked={showType}
                          onChange={(event) =>
                            updateAttributes({
                              showType: event.currentTarget.checked,
                            })
                          }
                        />
                        <Checkbox
                          label={t("Date")}
                          checked={showDate}
                          onChange={(event) =>
                            updateAttributes({
                              showDate: event.currentTarget.checked,
                            })
                          }
                        />
                        <Checkbox
                          label={t("Folder")}
                          checked={showDirectory}
                          onChange={(event) =>
                            updateAttributes({
                              showDirectory: event.currentTarget.checked,
                            })
                          }
                        />
                      </Group>
                    </Group>

                    <Group justify="space-between">
                      <Button
                        variant="default"
                        size="xs"
                        onClick={() => {
                          setFilters("*");
                          updateAttributes({ filters: "*" });
                        }}
                      >
                        {t("Reset filter")}
                      </Button>
                      <Button size="xs" onClick={closeSettings}>
                        {t("Done")}
                      </Button>
                    </Group>
                  </Stack>
                </Popover.Dropdown>
              </Popover>
            )}
            <Tooltip label={t("Open files")} withArrow>
              <ActionIcon
                variant="subtle"
                color="dark"
                onClick={openFilesPage}
                disabled={!spaceSlug || !pageSlug}
                aria-label={t("Open files")}
              >
                <IconExternalLink size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>

        {collapsed ? null : attachments.isLoading ? (
          <Group justify="center" py="lg">
            <Loader size="sm" />
          </Group>
        ) : attachments.isError ? (
          <Text c="red" ta="center" className={classes.empty}>
            {t("Failed to load files")}
          </Text>
        ) : filteredFiles.length === 0 ? (
          <Text c="dimmed" className={classes.empty}>
            {files.length === 0
              ? t("No files uploaded")
              : t("No matching files")}
          </Text>
        ) : (
          <ScrollArea.Autosize mah={360}>
            <div className={classes.list}>
              {filteredFiles.map((file) => (
                <Group
                  key={file.id}
                  className={classes.fileRow}
                  justify="space-between"
                  wrap="nowrap"
                >
                  <Group gap="sm" wrap="nowrap" className={classes.fileMain}>
                    <IconFile size={18} style={{ flexShrink: 0 }} />
                    <div className={classes.fileMain}>
                      <Text
                        component="a"
                        href={fileUrl(file)}
                        target="_blank"
                        rel="noopener noreferrer"
                        size="sm"
                        fw={500}
                        truncate
                        className={classes.fileName}
                        onClick={() =>
                          logAction.mutate({
                            attachmentId: file.id,
                            action: "download",
                          })
                        }
                      >
                        {file.fileName}
                      </Text>
                      <Group gap={6} wrap="nowrap" className={classes.meta}>
                        {showDirectory && (
                          <Text size="xs" c="dimmed" truncate>
                            {fileDirectory(file)}
                          </Text>
                        )}
                        {showType && (
                          <Badge size="xs" variant="light" color="gray">
                            {file.fileExt || file.mimeType || t("file")}
                          </Badge>
                        )}
                        {showSize && (
                          <Text size="xs" c="dimmed">
                            {formatBytes(Number(file.fileSize) || 0)}
                          </Text>
                        )}
                        {showDate && (
                          <Text size="xs" c="dimmed">
                            {formatDate(file.updatedAt || file.createdAt)}
                          </Text>
                        )}
                      </Group>
                    </div>
                  </Group>

                  <Group gap={4} wrap="nowrap">
                    <Tooltip label={t("Download")} withArrow>
                      <ActionIcon
                        variant="subtle"
                        color="dark"
                        onClick={() => downloadFile(file)}
                        aria-label={t("Download")}
                      >
                        <IconDownload size={18} />
                      </ActionIcon>
                    </Tooltip>
                    <Tooltip label={t("Copy link")} withArrow>
                      <ActionIcon
                        variant="subtle"
                        color="dark"
                        onClick={() => copyLink(file)}
                        aria-label={t("Copy link")}
                      >
                        <IconCopy size={18} />
                      </ActionIcon>
                    </Tooltip>
                  </Group>
                </Group>
              ))}
            </div>
          </ScrollArea.Autosize>
        )}
      </div>
    </NodeViewWrapper>
  );
}
