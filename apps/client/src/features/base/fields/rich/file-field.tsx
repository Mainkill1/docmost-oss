/**
 * `file` field descriptor (Unit F2). Attachment(s) uploaded via the existing
 * `uploadFile` service (same path images/attachments use), stored inline in the
 * cell as `{ files: BaseFileRef[] }` (there is no attachment side-table in
 * `references`). Rendered as downloadable file chips. No configurable options.
 */

import React, { useRef, useState } from "react";
import { ActionIcon, Group, Loader, Pill, Text, Tooltip } from "@mantine/core";
import { IconPaperclip, IconPlus } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { getFileUrl } from "@/lib/config";
import { getFileUploadSizeLimit } from "@/lib/config";
import { formatBytes } from "@/lib";
import { uploadFile } from "@/features/page/services/page-service";
import type { IAttachment } from "@/features/attachments/types/attachment.types";
import type { BaseCellValue } from "@/features/base/types/base.types";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { asFileRefs, type BaseFileRef } from "./shared/util";

function refFromAttachment(a: IAttachment): BaseFileRef {
  return {
    id: a.id,
    name: a.fileName,
    path: `/api/files/${a.id}/${a.fileName}`,
    mime: a.mimeType,
    ext: a.fileExt,
    size: a.fileSize,
  };
}

function FileChips({
  files,
  onRemove,
}: {
  files: BaseFileRef[];
  onRemove?: (id: string) => void;
}) {
  if (files.length === 0) return null;
  return (
    <Group gap={4} wrap="wrap" style={{ overflow: "hidden" }}>
      {files.map((f) =>
        onRemove ? (
          <Pill key={f.id} withRemoveButton onRemove={() => onRemove(f.id)}>
            {f.name}
          </Pill>
        ) : (
          <a
            key={f.id}
            href={f.path ? getFileUrl(f.path) : "#"}
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none" }}
          >
            <Pill>
              <Group gap={4} wrap="nowrap" component="span">
                <IconPaperclip size={13} />
                {f.name}
                {typeof f.size === "number" && (
                  <Text component="span" size="xs" c="dimmed">
                    {formatBytes(f.size)}
                  </Text>
                )}
              </Group>
            </Pill>
          </a>
        ),
      )}
    </Group>
  );
}

function FileCellRenderer({ value }: CellRendererProps) {
  return <FileChips files={asFileRefs(value)} />;
}

function FileEditor({
  value,
  pageId,
  onChange,
}: {
  value: BaseCellValue;
  pageId: string;
  onChange: (v: BaseCellValue) => void;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const files = asFileRefs(value);

  const setFiles = (next: BaseFileRef[]) =>
    onChange(next.length === 0 ? null : { files: next });

  const handlePick = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploading(true);
    try {
      const added: BaseFileRef[] = [];
      for (const file of Array.from(list)) {
        if (file.size > getFileUploadSizeLimit()) {
          notifications.show({
            color: "red",
            message: t("File exceeds the {{limit}} attachment limit", {
              limit: formatBytes(getFileUploadSizeLimit()),
            }),
          });
          continue;
        }
        const attachment = await uploadFile(file, pageId);
        added.push(refFromAttachment(attachment));
      }
      if (added.length > 0) setFiles([...files, ...added]);
    } catch (err: any) {
      notifications.show({
        color: "red",
        message: err?.response?.data?.message ?? t("Upload failed"),
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <Group gap={4} wrap="wrap">
      <FileChips files={files} onRemove={(id) => setFiles(files.filter((f) => f.id !== id))} />
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => handlePick(e.currentTarget.files)}
      />
      <Tooltip label={t("Upload files")} withArrow>
        <ActionIcon
          variant="light"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          aria-label={t("Upload files")}
        >
          {uploading ? <Loader size={14} /> : <IconPlus size={14} />}
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

function FileCellEditor(props: CellEditorProps) {
  return (
    <FileEditor value={props.value} pageId={props.property.pageId} onChange={props.onChange} />
  );
}

function FileRowDetailField(props: RowDetailFieldProps) {
  if (props.readOnly) {
    return <FileCellRenderer value={props.value} property={props.property} row={props.row} />;
  }
  return (
    <FileEditor value={props.value} pageId={props.property.pageId} onChange={props.onChange} />
  );
}

export const fileField: FieldDescriptor = {
  type: "file",
  icon: IconPaperclip,
  label: "File",
  CellRenderer: FileCellRenderer,
  CellEditor: FileCellEditor,
  RowDetailField: FileRowDetailField,
  // no ConfigUI — file has no configurable type_options.
  filterInputKind: "text",
  isSystem: false,
  supportedOperators: ["isEmpty", "isNotEmpty"],
};
