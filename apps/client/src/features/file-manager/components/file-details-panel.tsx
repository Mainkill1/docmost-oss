/**
 * Details / preview panel — the extensibility payoff. It resolves a preview
 * component from the preview registry (image/pdf/text ship by default; more can
 * register) and shows metadata + quick actions. Falls back to metadata-only
 * when no provider claims the file.
 */

import {
  ActionIcon,
  Box,
  Divider,
  Group,
  Loader,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { IconCopy, IconDownload, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { formatBytes } from "@/lib";
import { useAttachmentHistoryQuery } from "@/features/attachments/queries/page-attachment-query";
import { FileIcon } from "./file-icon";
import { getPreviewProvider } from "../registry/preview-registry";
import {
  isFile,
  type FileManagerNode,
  type FileNode,
} from "../types/file-manager.types";

function formatEvent(event: string) {
  return event.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** File activity feed backed by the existing POST /files/history endpoint. */
function FileActivity({ file }: { file: FileNode }) {
  const { t } = useTranslation();
  const history = useAttachmentHistoryQuery(file.id);
  const items = history.data?.items ?? [];

  return (
    <Stack gap={6}>
      <Text size="xs" fw={600} c="dimmed" tt="uppercase">
        {t("Activity")}
      </Text>
      {history.isLoading ? (
        <Group justify="center" py="sm">
          <Loader size="xs" />
        </Group>
      ) : items.length === 0 ? (
        <Text size="xs" c="dimmed">
          {t("No activity recorded")}
        </Text>
      ) : (
        items.slice(0, 20).map((entry) => (
          <Stack key={entry.id} gap={0}>
            <Text size="xs" fw={500}>
              {formatEvent(entry.event)}
            </Text>
            <Text size="10px" c="dimmed">
              {new Date(entry.createdAt).toLocaleString()} ·{" "}
              {entry.actor?.name || entry.actor?.email || entry.actorType}
            </Text>
          </Stack>
        ))
      )}
    </Stack>
  );
}

export interface FileDetailsPanelProps {
  node: FileManagerNode | null;
  onClose: () => void;
  onDownload?: (node: FileNode) => void;
  onCopyLink?: (node: FileNode) => void;
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <Group justify="space-between" gap="sm" wrap="nowrap">
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="xs" ta="right" truncate maw={180}>
        {value}
      </Text>
    </Group>
  );
}

export function FileDetailsPanel(props: FileDetailsPanelProps) {
  const { t } = useTranslation();
  const { node } = props;

  if (!node) {
    return (
      <Stack align="center" justify="center" h="100%" p="md">
        <Text size="sm" c="dimmed">
          {t("Select a file to see details")}
        </Text>
      </Stack>
    );
  }

  const file = isFile(node) ? node : null;
  const provider = file ? getPreviewProvider(file) : undefined;

  return (
    <Stack gap="sm" p="md" h="100%" style={{ overflow: "auto" }}>
      <Group justify="space-between" wrap="nowrap">
        <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
          <FileIcon node={node} />
          <Text size="sm" fw={600} truncate>
            {node.name}
          </Text>
        </Group>
        <ActionIcon variant="subtle" color="gray" onClick={props.onClose} aria-label={t("Close")}>
          <IconX size={16} />
        </ActionIcon>
      </Group>

      {file && (
        <Box
          style={{
            borderRadius: 8,
            padding: 8,
            background: "var(--mantine-color-default-hover)",
            display: "flex",
            justifyContent: "center",
          }}
        >
          {provider ? (
            <provider.Component file={file} dense />
          ) : (
            <Stack align="center" gap={4} py="lg">
              <FileIcon node={node} size={48} />
              <Text size="xs" c="dimmed">
                {t("No preview available")}
              </Text>
            </Stack>
          )}
        </Box>
      )}

      <Divider />

      <Stack gap={6}>
        {file && <MetaRow label={t("Type")} value={file.mimeType || file.typeGroup} />}
        {file && <MetaRow label={t("Size")} value={formatBytes(file.sizeBytes)} />}
        {node.updatedAt && (
          <MetaRow
            label={t("Modified")}
            value={new Date(node.updatedAt).toLocaleString()}
          />
        )}
        {node.createdAt && (
          <MetaRow
            label={t("Created")}
            value={new Date(node.createdAt).toLocaleString()}
          />
        )}
      </Stack>

      {file && (
        <>
          <Divider />
          <FileActivity file={file} />
        </>
      )}

      {file && (
        <Group gap="xs" mt="auto">
          <Tooltip label={t("Download")} withArrow>
            <ActionIcon
              variant="light"
              onClick={() => props.onDownload?.(file)}
              aria-label={t("Download")}
            >
              <IconDownload size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("Copy link")} withArrow>
            <ActionIcon
              variant="light"
              onClick={() => props.onCopyLink?.(file)}
              aria-label={t("Copy link")}
            >
              <IconCopy size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      )}
    </Stack>
  );
}
