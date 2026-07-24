/**
 * Toolbar — view toggle (grid/list), sort menu, type filter, search, upload,
 * new folder. Stateless: reads controller state, calls its setters. Upload is
 * enabled only inside a page (attachments belong to a page); New folder is
 * enabled whenever the level is writable.
 */

import { useRef } from "react";
import {
  ActionIcon,
  Button,
  Group,
  Menu,
  SegmentedControl,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowsSort,
  IconFolderPlus,
  IconLayoutGrid,
  IconList,
  IconSearch,
  IconUpload,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type {
  FileManagerFilter,
  FileManagerSort,
  FileManagerSortKey,
  FileManagerViewMode,
  FileTypeGroup,
} from "../types/file-manager.types";

const SORT_KEYS: { key: FileManagerSortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "size", label: "Size" },
  { key: "updatedAt", label: "Last modified" },
  { key: "type", label: "Type" },
];

const TYPE_OPTIONS: { value: FileTypeGroup | "all"; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "image", label: "Images" },
  { value: "video", label: "Video" },
  { value: "audio", label: "Audio" },
  { value: "pdf", label: "PDFs" },
  { value: "document", label: "Documents" },
  { value: "text", label: "Text" },
  { value: "archive", label: "Archives" },
  { value: "file", label: "Other" },
];

export interface FileManagerToolbarProps {
  viewMode: FileManagerViewMode;
  onViewModeChange: (m: FileManagerViewMode) => void;
  sort: FileManagerSort;
  onSortChange: (s: FileManagerSort) => void;
  filter: FileManagerFilter;
  onFilterChange: (patch: Partial<FileManagerFilter>) => void;
  onUpload: (files: FileList) => void;
  onCreateFolder?: () => void;
  /** Upload is only possible inside a page (attachments belong to a page). */
  uploadEnabled?: boolean;
  readOnly?: boolean;
  busy?: boolean;
}

export function FileManagerToolbar(props: FileManagerToolbarProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Group justify="space-between" gap="sm" wrap="wrap">
      <Group gap="xs" wrap="nowrap">
        <TextInput
          size="xs"
          w={220}
          leftSection={<IconSearch size={14} />}
          placeholder={t("Search files")}
          value={props.filter.query}
          onChange={(e) => props.onFilterChange({ query: e.currentTarget.value })}
        />
        <Menu shadow="md" width={180}>
          <Menu.Target>
            <Button size="xs" variant="default" leftSection={<IconArrowsSort size={14} />}>
              {t("Sort")}
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>{t("Sort by")}</Menu.Label>
            {SORT_KEYS.map((s) => (
              <Menu.Item
                key={s.key}
                onClick={() =>
                  props.onSortChange({
                    key: s.key,
                    direction:
                      props.sort.key === s.key && props.sort.direction === "asc"
                        ? "desc"
                        : "asc",
                  })
                }
              >
                {t(s.label)}
                {props.sort.key === s.key
                  ? props.sort.direction === "asc"
                    ? " ↑"
                    : " ↓"
                  : ""}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
        <Menu shadow="md" width={160}>
          <Menu.Target>
            <Button size="xs" variant="default">
              {t(
                TYPE_OPTIONS.find((o) => o.value === props.filter.typeGroup)?.label ??
                  "All types",
              )}
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {TYPE_OPTIONS.map((o) => (
              <Menu.Item
                key={o.value}
                onClick={() => props.onFilterChange({ typeGroup: o.value })}
              >
                {t(o.label)}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      </Group>

      <Group gap="xs" wrap="nowrap">
        <SegmentedControl
          size="xs"
          value={props.viewMode}
          onChange={(v) => props.onViewModeChange(v as FileManagerViewMode)}
          data={[
            { value: "grid", label: <IconLayoutGrid size={16} /> },
            { value: "list", label: <IconList size={16} /> },
          ]}
        />
        {!props.readOnly && (
          <>
            <Tooltip label={t("New folder")} withArrow>
              <ActionIcon
                variant="default"
                size="input-xs"
                aria-label={t("New folder")}
                onClick={props.onCreateFolder}
              >
                <IconFolderPlus size={16} />
              </ActionIcon>
            </Tooltip>
            <input
              ref={inputRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.currentTarget.files) props.onUpload(e.currentTarget.files);
                e.currentTarget.value = "";
              }}
            />
            <Tooltip
              label={t("Open a page to upload files")}
              withArrow
              disabled={props.uploadEnabled !== false}
            >
              <Button
                size="xs"
                leftSection={<IconUpload size={14} />}
                loading={props.busy}
                disabled={props.uploadEnabled === false}
                onClick={() => inputRef.current?.click()}
              >
                {t("Upload")}
              </Button>
            </Tooltip>
          </>
        )}
      </Group>
    </Group>
  );
}
