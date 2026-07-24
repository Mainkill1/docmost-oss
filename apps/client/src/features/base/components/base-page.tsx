import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ActionIcon,
  Box,
  Button,
  Center,
  Group,
  Loader,
  Menu,
  Modal,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconDots,
  IconPencil,
  IconPlus,
  IconTable,
  IconTrash,
} from "@tabler/icons-react";
import { PageAccessPanel } from "@/features/page-permission";
import { PublicLinkPanel } from "@/features/share/components/public-link-panel.tsx";
import { useBaseResolver } from "@/features/base/queries/use-base-resolver";
import {
  useCreateViewMutation,
  useUpdateViewMutation,
  useDeleteViewMutation,
} from "@/features/base/queries/use-base-mutations";
import { getViewRenderer } from "@/features/base/registry/view-registry";
import { BaseCsvExportButton } from "@/features/base/peripheral";
import { BaseToolbar, ViewDraftBanner } from "@/features/base/views-config";
import { useBaseRealtime } from "@/features/base/realtime/use-base-realtime";
import { ensureBaseRegistered } from "@/features/base/bootstrap";
import type { IBaseView } from "@/features/base/types/base.types";

// Register field descriptors + view renderers into their registries the first
// time this lazy-loaded route module is evaluated, before the shell renders.
ensureBaseRegistered();

interface BasePageShellProps {
  pageId: string;
  /** compact rendering inside another page (base-embed node). */
  embedded?: boolean;
}

/**
 * Base-page shell (Work Unit K). Loads the base via the resolver, renders the
 * view-tab bar with create/rename/delete, and delegates the body to the
 * view-registry (Units D/E register the real renderers; a placeholder shows
 * until they land). The shell never imports a concrete view directly.
 */
export function BasePageShell({ pageId, embedded = false }: BasePageShellProps) {
  const { t } = useTranslation();
  const {
    base,
    views,
    currentView,
    setCurrentViewId,
    isLoading,
    isError,
  } = useBaseResolver(pageId);

  // Subscribe to the base room and reconcile granular realtime events into the
  // query caches (Unit I). No-op until the socket connects.
  useBaseRealtime(pageId);

  const createView = useCreateViewMutation(pageId);
  const updateView = useUpdateViewMutation(pageId);
  const deleteView = useDeleteViewMutation(pageId);

  const [renameTarget, setRenameTarget] = useState<IBaseView | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [shareOpened, setShareOpened] = useState(false);

  if (isLoading) {
    return (
      <Center h={embedded ? 160 : "60vh"}>
        <Loader size="sm" />
      </Center>
    );
  }

  if (isError || !base) {
    return (
      <Center h={embedded ? 160 : "60vh"}>
        <Text c="dimmed" size="sm">
          {t("This base could not be loaded.")}
        </Text>
      </Center>
    );
  }

  const canEdit = base.permissions?.canEdit ?? false;

  const handleCreateView = () => {
    const n = views.length + 1;
    createView.mutate(
      { name: t("Table {{n}}", { n }), type: "table" },
      { onSuccess: (view) => setCurrentViewId(view.id) },
    );
  };

  const openRename = (view: IBaseView) => {
    setRenameTarget(view);
    setRenameValue(view.name);
  };

  const submitRename = () => {
    const name = renameValue.trim();
    if (renameTarget && name && name !== renameTarget.name) {
      updateView.mutate({ viewId: renameTarget.id, name });
    }
    setRenameTarget(null);
  };

  const handleDeleteView = (view: IBaseView) => {
    if (views.length <= 1) return; // a base keeps at least one view
    deleteView.mutate(
      { viewId: view.id },
      {
        onSuccess: () => {
          if (currentView?.id === view.id) {
            const next = views.find((v) => v.id !== view.id);
            if (next) setCurrentViewId(next.id);
          }
        },
      },
    );
  };

  const renderer = currentView
    ? getViewRenderer(currentView.type)
    : undefined;
  const ViewComponent = renderer?.ViewComponent;
  const ToolbarExtras = renderer?.ToolbarExtras;

  return (
    <Box px={embedded ? 0 : "md"} py={embedded ? 0 : "sm"}>
      {!embedded && (
        <Group gap="xs" mb="xs">
          {base.icon && <Text size="xl">{base.icon}</Text>}
          <Text fw={600} fz="lg" lineClamp={1}>
            {base.name || t("Untitled base")}
          </Text>
        </Group>
      )}

      <Group justify="space-between" align="center" wrap="nowrap" mb="xs">
        <Tabs
          value={currentView?.id ?? null}
          onChange={(id) => id && setCurrentViewId(id)}
          variant="outline"
          style={{ flex: 1, minWidth: 0 }}
        >
          <Tabs.List>
            {views.map((view) => (
              <Tabs.Tab
                key={view.id}
                value={view.id}
                leftSection={<IconTable size={14} />}
                rightSection={
                  canEdit && currentView?.id === view.id ? (
                    <Menu shadow="md" width={160} position="bottom-start">
                      <Menu.Target>
                        <ActionIcon
                          component="div"
                          variant="subtle"
                          size="xs"
                          aria-label={t("View options")}
                        >
                          <IconDots size={14} />
                        </ActionIcon>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Item
                          leftSection={<IconPencil size={14} />}
                          onClick={() => openRename(view)}
                        >
                          {t("Rename")}
                        </Menu.Item>
                        <Menu.Item
                          color="red"
                          leftSection={<IconTrash size={14} />}
                          disabled={views.length <= 1}
                          onClick={() => handleDeleteView(view)}
                        >
                          {t("Delete")}
                        </Menu.Item>
                      </Menu.Dropdown>
                    </Menu>
                  ) : undefined
                }
              >
                {view.name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>

        <Group gap="xs" wrap="nowrap">
          {currentView && <BaseToolbar base={base} view={currentView} />}
          {currentView && ToolbarExtras && (
            <ToolbarExtras
              base={base}
              view={currentView}
              embedded={embedded}
            />
          )}
          {!embedded && <BaseCsvExportButton pageId={pageId} />}
          {!embedded && (
            <Button
              size="compact-sm"
              variant="default"
              onClick={() => setShareOpened(true)}
            >
              {t("Share")}
            </Button>
          )}
          {canEdit && (
            <Button
              size="compact-sm"
              variant="subtle"
              leftSection={<IconPlus size={14} />}
              onClick={handleCreateView}
              loading={createView.isPending}
            >
              {t("Add view")}
            </Button>
          )}
        </Group>
      </Group>

      {currentView && <ViewDraftBanner base={base} view={currentView} />}

      {currentView && ViewComponent ? (
        <ViewComponent base={base} view={currentView} embedded={embedded} />
      ) : (
        <Center h={embedded ? 160 : "40vh"}>
          <Text c="dimmed" size="sm">
            {t("This base has no views yet.")}
          </Text>
        </Center>
      )}

      <Modal
        opened={renameTarget !== null}
        onClose={() => setRenameTarget(null)}
        title={t("Rename view")}
        size="sm"
      >
        <TextInput
          value={renameValue}
          onChange={(e) => setRenameValue(e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Enter" && submitRename()}
          data-autofocus
          maxLength={200}
        />
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setRenameTarget(null)}>
            {t("Cancel")}
          </Button>
          <Button onClick={submitRename}>{t("Save")}</Button>
        </Group>
      </Modal>

      <Modal
        title={t("Share")}
        size={600}
        opened={shareOpened}
        onClose={() => setShareOpened(false)}
      >
        <Tabs defaultValue="people">
          <Tabs.List mb="md">
            <Tabs.Tab value="people">{t("People")}</Tabs.Tab>
            <Tabs.Tab value="public-link">{t("Public link")}</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="people">
            <PageAccessPanel pageId={pageId} />
          </Tabs.Panel>

          <Tabs.Panel value="public-link">
            <PublicLinkPanel pageId={pageId} readOnly={!canEdit} />
          </Tabs.Panel>
        </Tabs>
      </Modal>
    </Box>
  );
}

/** Route component for `/base/:pageId`. */
export default function BasePage() {
  const { pageId } = useParams();
  const { t } = useTranslation();

  if (!pageId) {
    return (
      <Center h="60vh">
        <Text c="dimmed" size="sm">
          {t("This base could not be loaded.")}
        </Text>
      </Center>
    );
  }

  return <BasePageShell pageId={pageId} />;
}
