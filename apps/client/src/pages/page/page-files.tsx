import { Fragment, useRef, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Container,
  Drawer,
  Group,
  Loader,
  Menu,
  Modal,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  IconCopy,
  IconDots,
  IconDownload,
  IconFolder,
  IconHistory,
  IconLock,
  IconPencil,
  IconTrash,
  IconUpload,
  IconX,
} from "@tabler/icons-react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageHeader from "@/features/page/components/header/page-header";
import { usePageQuery } from "@/features/page/queries/page-query";
import { extractPageSlugId, formatBytes } from "@/lib";
import { getFileUrl } from "@/lib/config";
import {
  buildPageUrl,
  getPageTitle,
  withCurrentEmbedParam,
} from "@/features/page/page.utils";
import {
  useAttachmentHistoryQuery,
  useDeleteAttachmentMutation,
  useLogAttachmentActionMutation,
  usePageAttachmentsQuery,
  useRenameAttachmentMutation,
} from "@/features/attachments/queries/page-attachment-query";
import { IPageAttachment } from "@/features/attachments/services/page-attachment-service";
import { uploadFile } from "@/features/page/services/page-service";
import { notifications } from "@mantine/notifications";
import { useClipboard } from "@/hooks/use-clipboard";
import {
  PageAccessPanel,
  RestrictionStateBadge,
  usePageRestrictionState,
} from "@/features/page-permission";

function fileUrl(file: IPageAttachment) {
  return getFileUrl(`/api/files/${file.id}/${encodeURIComponent(file.fileName)}`);
}

function formatDate(value?: string | Date | null) {
  if (!value) return "";
  return new Date(value).toLocaleString();
}

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg"];

function isImageFile(file: IPageAttachment) {
  return (
    file.isImage ||
    file.directory === "Attached-Images" ||
    file.mimeType?.toLowerCase().startsWith("image/") ||
    IMAGE_EXTENSIONS.includes(file.fileExt?.toLowerCase() ?? "")
  );
}

export default function PageFiles() {
  const { t } = useTranslation();
  const { pageSlug, spaceSlug } = useParams();
  const navigate = useNavigate();
  const pageId = extractPageSlugId(pageSlug);
  const { data: page, isLoading: pageLoading, isError: pageError } = usePageQuery({ pageId });
  const canEdit = page?.permissions?.canEdit ?? page?.canEdit ?? false;
  const attachments = usePageAttachmentsQuery(page?.id);
  const renameMutation = useRenameAttachmentMutation(page?.id);
  const deleteMutation = useDeleteAttachmentMutation(page?.id);
  const logAction = useLogAttachmentActionMutation();
  const clipboard = useClipboard();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [renameTarget, setRenameTarget] = useState<IPageAttachment | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [historyTarget, setHistoryTarget] = useState<IPageAttachment | null>(null);
  const [shareOpened, setShareOpened] = useState(false);
  const { isRestricted } = usePageRestrictionState(page?.id);
  const history = useAttachmentHistoryQuery(historyTarget?.id);
  const files = attachments.data?.items ?? [];
  const imageFiles = files.filter(isImageFile);
  const standardFiles = files.filter((file) => !isImageFile(file));
  const fileGroups = [
    { name: "Attached-Images", items: imageFiles },
    { name: "Files", items: standardFiles },
  ].filter((group) => group.items.length > 0);

  const openUpload = () => fileInputRef.current?.click();

  const closeFiles = () => {
    if (!page) return;
    navigate(withCurrentEmbedParam(buildPageUrl(page.space?.slug || spaceSlug, page.slugId, page.title)));
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || !page?.id) return;
    setIsUploading(true);
    try {
      for (const file of Array.from(files)) {
        await uploadFile(file, page.id);
      }
      notifications.show({ message: t("File uploaded") });
      await attachments.refetch();
    } catch (err: any) {
      notifications.show({
        color: "red",
        message: err?.response?.data?.message || t("Failed to upload file"),
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const copyLink = (file: IPageAttachment) => {
    logAction.mutate({ attachmentId: file.id, action: "copy-link" });
    clipboard.copy(fileUrl(file));
    notifications.show({ message: t("Link copied") });
  };

  const downloadFile = (file: IPageAttachment) => {
    logAction.mutate({ attachmentId: file.id, action: "download" });
    window.open(fileUrl(file), "_blank", "noopener,noreferrer");
  };

  const openRename = (file: IPageAttachment) => {
    setRenameTarget(file);
    setRenameValue(file.fileName);
  };

  const submitRename = async () => {
    if (!renameTarget) return;
    await renameMutation.mutateAsync({
      attachmentId: renameTarget.id,
      fileName: renameValue,
    });
    notifications.show({ message: t("File renamed") });
    setRenameTarget(null);
  };

  const confirmDelete = (file: IPageAttachment) => {
    modals.openConfirmModal({
      title: t("Delete file"),
      children: (
        <Text size="sm">
          {t("Remove {{name}} from this page's file list?", {
            name: file.fileName,
          })}
        </Text>
      ),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        await deleteMutation.mutateAsync(file.id);
        notifications.show({ message: t("File removed") });
      },
    });
  };

  const openHistory = (file: IPageAttachment) => {
    setHistoryTarget(file);
  };

  const openPermissions = (file: IPageAttachment) => {
    logAction.mutate({ attachmentId: file.id, action: "permission-viewed" });
    notifications.show({
      message: t("Files inherit permissions from the parent page"),
    });
  };

  return (
    <>
      <PageHeader readOnly={!canEdit} />

      <Container size="xl" pt={72} pb={80}>
        <Stack gap="lg">
          <Group justify="space-between" align="flex-start">
            <div>
              <Title order={2}>{t("Files")}</Title>
              <Text size="sm" c="dimmed">
                {getPageTitle(page?.title, page?.isBase, t)}
              </Text>
            </div>

            <Group gap="xs">
              <Tooltip label={t("Close")} withArrow>
                <ActionIcon
                  variant="subtle"
                  color="dark"
                  size="lg"
                  onClick={closeFiles}
                  disabled={!page}
                  aria-label={t("Close")}
                >
                  <IconX size={20} />
                </ActionIcon>
              </Tooltip>
              <RestrictionStateBadge restricted={isRestricted}>
                <Button
                  variant="default"
                  size="compact-sm"
                  onClick={() => setShareOpened(true)}
                >
                  {t("Share")}
                </Button>
              </RestrictionStateBadge>
              {canEdit && (
                <Button
                  leftSection={<IconUpload size={16} />}
                  loading={isUploading}
                  onClick={openUpload}
                >
                  {t("Upload")}
                </Button>
              )}
            </Group>
          </Group>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            onChange={(event) => handleUpload(event.currentTarget.files)}
          />

          {pageLoading || attachments.isLoading ? (
            <Group justify="center" py="xl">
              <Loader size="sm" />
            </Group>
          ) : pageError || attachments.isError ? (
            <Text c="red" ta="center" py="xl">
              {t("Failed to load files")}
            </Text>
          ) : (
            <Table.ScrollContainer minWidth={940}>
              <Table verticalSpacing="sm" highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t("Name")}</Table.Th>
                    <Table.Th>{t("Type")}</Table.Th>
                    <Table.Th>{t("Size")}</Table.Th>
                    <Table.Th>{t("Uploaded by")}</Table.Th>
                    <Table.Th>{t("Uploaded")}</Table.Th>
                    <Table.Th>{t("Updated")}</Table.Th>
                    <Table.Th>{t("Permissions")}</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {fileGroups.map((group) => (
                    <Fragment key={group.name}>
                      <Table.Tr>
                        <Table.Td colSpan={8}>
                          <Group gap="xs" wrap="nowrap">
                            <IconFolder size={16} />
                            <Text fw={600} size="sm">
                              {group.name}
                            </Text>
                            <Badge variant="light" color="gray">
                              {group.items.length}
                            </Badge>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                      {group.items.map((file) => (
                        <Table.Tr key={file.id}>
                          <Table.Td>
                            <Text fw={500} size="sm" maw={320} truncate>
                              {file.fileName}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge variant="light" color="gray">
                              {file.fileExt || file.mimeType || t("file")}
                            </Badge>
                          </Table.Td>
                          <Table.Td>{formatBytes(Number(file.fileSize) || 0)}</Table.Td>
                          <Table.Td>
                            <Text size="sm" truncate maw={180}>
                              {file.creator?.name || file.creator?.email || file.creatorId}
                            </Text>
                          </Table.Td>
                          <Table.Td>{formatDate(file.createdAt)}</Table.Td>
                          <Table.Td>{formatDate(file.updatedAt)}</Table.Td>
                          <Table.Td>
                            <Tooltip label={t("Inherited from page")} withArrow>
                              <Badge
                                variant="outline"
                                color="gray"
                                leftSection={<IconLock size={12} />}
                              >
                                {t("Inherited")}
                              </Badge>
                            </Tooltip>
                          </Table.Td>
                          <Table.Td>
                            <Group gap={4} justify="flex-end" wrap="nowrap">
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
                              <Menu width={190} position="bottom-end" withArrow>
                                <Menu.Target>
                                  <ActionIcon
                                    variant="subtle"
                                    color="dark"
                                    aria-label={t("File actions")}
                                  >
                                    <IconDots size={18} />
                                  </ActionIcon>
                                </Menu.Target>
                                <Menu.Dropdown>
                                  <Menu.Item
                                    leftSection={<IconHistory size={16} />}
                                    onClick={() => openHistory(file)}
                                  >
                                    {t("History")}
                                  </Menu.Item>
                                  <Menu.Item
                                    leftSection={<IconLock size={16} />}
                                    onClick={() => openPermissions(file)}
                                  >
                                    {t("Permissions")}
                                  </Menu.Item>
                                  {canEdit && (
                                    <Menu.Item
                                      leftSection={<IconPencil size={16} />}
                                      onClick={() => openRename(file)}
                                    >
                                      {t("Rename")}
                                    </Menu.Item>
                                  )}
                                  {canEdit && (
                                    <Menu.Item
                                      color="red"
                                      leftSection={<IconTrash size={16} />}
                                      onClick={() => confirmDelete(file)}
                                    >
                                      {t("Delete")}
                                    </Menu.Item>
                                  )}
                                </Menu.Dropdown>
                              </Menu>
                            </Group>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Fragment>
                  ))}
                  {files.length === 0 && (
                    <Table.Tr>
                      <Table.Td colSpan={8}>
                        <Text c="dimmed" ta="center" py="xl">
                          {t("No files uploaded")}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
        </Stack>
      </Container>

      <Modal
        opened={shareOpened}
        onClose={() => setShareOpened(false)}
        title={t("Share")}
        size={600}
        closeButtonProps={{ "aria-label": t("Close") }}
      >
        <PageAccessPanel pageId={page?.id} />
      </Modal>

      <Modal
        opened={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title={t("Rename file")}
      >
        <Stack>
          <TextInput
            label={t("File name")}
            value={renameValue}
            onChange={(event) => setRenameValue(event.currentTarget.value)}
            data-autofocus
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setRenameTarget(null)}>
              {t("Cancel")}
            </Button>
            <Button onClick={submitRename} loading={renameMutation.isPending}>
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Drawer
        opened={!!historyTarget}
        onClose={() => setHistoryTarget(null)}
        position="right"
        size="md"
        title={historyTarget?.fileName || t("File history")}
      >
        {history.isLoading ? (
          <Group justify="center" py="xl">
            <Loader size="sm" />
          </Group>
        ) : (
          <Stack gap="sm">
            {(history.data?.items ?? []).map((entry) => (
              <Stack key={entry.id} gap={2} p="sm" style={{ borderBottom: "1px solid var(--mantine-color-gray-3)" }}>
                <Text size="sm" fw={600}>
                  {entry.event}
                </Text>
                <Text size="xs" c="dimmed">
                  {formatDate(entry.createdAt)} · {entry.actor?.name || entry.actor?.email || entry.actorType}
                </Text>
                {entry.metadata?.fileName && (
                  <Text size="xs" c="dimmed">
                    {entry.metadata.fileName}
                  </Text>
                )}
              </Stack>
            ))}
            {history.data?.items?.length === 0 && (
              <Text c="dimmed" ta="center" py="xl">
                {t("No history recorded")}
              </Text>
            )}
          </Stack>
        )}
      </Drawer>
    </>
  );
}
