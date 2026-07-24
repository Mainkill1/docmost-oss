/**
 * Move-to modal — a compact folder navigator for picking a destination folder.
 * Lists folders lazily via POST /files/folders/list (per parent) so the user
 * can descend into the target and "Move here". Root ("no folder") is always an
 * option. The folder being moved (and, best-effort, itself) is excluded.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { IconChevronRight, IconFolder, IconHome } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { listFolders } from "../services/file-manager-service";
import type { IFileFolder } from "../folder-contract";

export interface MoveModalProps {
  opened: boolean;
  onClose: () => void;
  spaceId: string | undefined;
  /** Page context for the destination (null = space root). */
  pageId: string | null;
  /** Folder id being moved — excluded as a destination. */
  excludeFolderId?: string | null;
  onConfirm: (targetFolderId: string | null) => void;
  count: number;
}

export function MoveModal({
  opened,
  onClose,
  spaceId,
  pageId,
  excludeFolderId,
  onConfirm,
  count,
}: MoveModalProps) {
  const { t } = useTranslation();
  // Stack of folders we've descended into; last = current parent (null = root).
  const [stack, setStack] = useState<IFileFolder[]>([]);
  const parent = stack[stack.length - 1] ?? null;
  const parentId = parent?.id ?? null;

  const query = useQuery({
    queryKey: ["file-manager", "move-folders", spaceId ?? null, pageId, parentId],
    queryFn: () =>
      listFolders({
        spaceId: spaceId as string,
        pageId: pageId ?? undefined,
        parentId,
      }),
    enabled: opened && !!spaceId,
  });

  const folders = (query.data ?? []).filter((f) => f.id !== excludeFolderId);

  const reset = () => setStack([]);
  const handleClose = () => {
    reset();
    onClose();
  };

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={t("Move {{count}} item(s)", { count })}
      size="md"
    >
      <Stack gap="sm">
        <Group gap={4} wrap="nowrap">
          <UnstyledButton onClick={reset}>
            <Group gap={4}>
              <IconHome size={14} />
              <Text size="sm" c={parent ? "dimmed" : undefined} fw={parent ? 400 : 600}>
                {pageId ? t("Page root") : t("Space root")}
              </Text>
            </Group>
          </UnstyledButton>
          {stack.map((f, i) => (
            <Group key={f.id} gap={4} wrap="nowrap">
              <IconChevronRight size={12} color="var(--mantine-color-dimmed)" />
              <UnstyledButton onClick={() => setStack((s) => s.slice(0, i + 1))}>
                <Text
                  size="sm"
                  fw={i === stack.length - 1 ? 600 : 400}
                  c={i === stack.length - 1 ? undefined : "dimmed"}
                >
                  {f.name}
                </Text>
              </UnstyledButton>
            </Group>
          ))}
        </Group>

        <Stack gap={2} mih={160} style={{ maxHeight: 280, overflow: "auto" }}>
          {query.isLoading ? (
            <Group justify="center" py="xl">
              <Loader size="sm" />
            </Group>
          ) : folders.length === 0 ? (
            <Text size="sm" c="dimmed" ta="center" py="lg">
              {t("No sub-folders here")}
            </Text>
          ) : (
            folders.map((folder) => (
              <UnstyledButton
                key={folder.id}
                onClick={() => setStack((s) => [...s, folder])}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "6px 8px",
                  borderRadius: 6,
                }}
                className="file-move-row"
              >
                <Group gap="xs" wrap="nowrap">
                  <IconFolder size={16} color="var(--mantine-color-yellow-6)" />
                  <Text size="sm">{folder.name}</Text>
                </Group>
                <IconChevronRight size={14} color="var(--mantine-color-dimmed)" />
              </UnstyledButton>
            ))
          )}
        </Stack>

        <Group justify="flex-end">
          <Button variant="default" onClick={handleClose}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={() => {
              onConfirm(parentId);
              handleClose();
            }}
          >
            {parent ? t("Move to “{{name}}”", { name: parent.name }) : t("Move here")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
