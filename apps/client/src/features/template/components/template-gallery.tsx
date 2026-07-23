import { ReactNode, useMemo, useState } from "react";
import {
  Button,
  Center,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { IPage } from "@/features/page/types/page.types.ts";
import { useGetSpacesQuery } from "@/features/space/queries/space-query.ts";
import { ITemplate } from "@/features/template/types/template.types.ts";
import { useTemplatesQuery } from "@/features/template/queries/template-query.ts";
import { useTemplatePermissions } from "@/features/template/hooks/use-template-permissions.ts";
import { useDeleteTemplateModal } from "@/features/template/hooks/use-delete-template-modal.ts";
import {
  deriveTemplateTier,
  isTemplateStale,
  personalSpaceResolver,
} from "@/features/template/utils/template.utils.ts";
import { TemplateCard } from "@/features/template/components/template-card.tsx";
import { TemplateCardSkeleton } from "@/features/template/components/template-card-skeleton.tsx";
import { CreateTemplateModal } from "@/features/template/components/create-template-modal.tsx";
import { TemplatePreviewModal } from "@/features/template/components/template-preview-modal.tsx";
import { UseTemplateModal } from "@/features/template/components/use-template-modal.tsx";

const ALL_SPACES = "__all__";

interface TemplateGalleryProps {
  /** Navigate to the template editor route (integration owns routing). */
  onNavigateToEditor: (templateId: string) => void;
  /** Navigate to a freshly-created page after a template is used. */
  onNavigateToPage: (page: IPage) => void;
  /** Seam: read-only rich body for the preview modal. */
  renderPreviewContent?: (template: ITemplate) => ReactNode;
}

/**
 * Full-page template gallery (§2.1): heading, gated "New template" button, a
 * space filter, a responsive card grid with skeletons/empty state/load-more,
 * and the create/preview/use/delete flows wired together. Routing and tree
 * insertion are delegated to the caller so the gallery stays self-contained.
 */
export function TemplateGallery({
  onNavigateToEditor,
  onNavigateToPage,
  renderPreviewContent,
}: TemplateGalleryProps) {
  const { t } = useTranslation();
  const { canCreate, canManage } = useTemplatePermissions();
  const { openDeleteModal } = useDeleteTemplateModal();

  const [spaceFilter, setSpaceFilter] = useState<string>(ALL_SPACES);
  const [createOpen, setCreateOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [useTarget, setUseTarget] = useState<ITemplate | null>(null);

  const activeSpaceId = spaceFilter === ALL_SPACES ? undefined : spaceFilter;
  const {
    data,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useTemplatesQuery(activeSpaceId);

  const { data: spaces } = useGetSpacesQuery({ limit: 100 });
  const isPersonalSpace = useMemo(
    () => personalSpaceResolver(spaces?.items),
    [spaces?.items],
  );
  const spaceNameById = useMemo(() => {
    const map = new Map<string, string>();
    (spaces?.items ?? []).forEach((s) => map.set(s.id, s.name));
    return map;
  }, [spaces?.items]);

  const filterOptions = useMemo(
    () => [
      { value: ALL_SPACES, label: t("All templates") },
      ...(spaces?.items ?? []).map((s) => ({ value: s.id, label: s.name })),
    ],
    [spaces?.items, t],
  );

  const templates = useMemo(
    () => data?.pages.flatMap((p) => p.items) ?? [],
    [data],
  );
  const isEmpty = !isLoading && templates.length === 0;

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <Title order={2}>{t("Templates")}</Title>
        {canCreate && (
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => setCreateOpen(true)}
          >
            {t("New template")}
          </Button>
        )}
      </Group>

      <Group>
        <Select
          data={filterOptions}
          value={spaceFilter}
          onChange={(v) => setSpaceFilter(v ?? ALL_SPACES)}
          searchable
          w={260}
          aria-label={t("Filter by space")}
          comboboxProps={{ withinPortal: true }}
        />
      </Group>

      {isLoading ? (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {Array.from({ length: 6 }).map((_, i) => (
            <TemplateCardSkeleton key={i} />
          ))}
        </SimpleGrid>
      ) : isEmpty ? (
        <Center py="xl">
          <Text c="dimmed">{t("No templates found")}</Text>
        </Center>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {templates.map((template) => {
            const tier = deriveTemplateTier(template, isPersonalSpace);
            return (
              <TemplateCard
                key={template.id}
                template={template}
                tier={tier}
                spaceName={
                  template.spaceId
                    ? spaceNameById.get(template.spaceId)
                    : undefined
                }
                stale={isTemplateStale(template)}
                canManage={canManage(template)}
                onPreview={(tpl) => setPreviewId(tpl.id)}
                onUse={(tpl) => setUseTarget(tpl)}
                onEdit={(tpl) => onNavigateToEditor(tpl.id)}
                onDelete={(tpl) => openDeleteModal(tpl)}
              />
            );
          })}
        </SimpleGrid>
      )}

      {hasNextPage && (
        <Center>
          <Button
            variant="default"
            loading={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {t("Load more")}
          </Button>
        </Center>
      )}

      <CreateTemplateModal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(tpl) => onNavigateToEditor(tpl.id)}
      />

      <TemplatePreviewModal
        opened={!!previewId}
        templateId={previewId}
        onClose={() => setPreviewId(null)}
        canManage={canManage(templates.find((x) => x.id === previewId))}
        onEdit={(tpl) => {
          setPreviewId(null);
          onNavigateToEditor(tpl.id);
        }}
        onUse={(tpl) => {
          setPreviewId(null);
          setUseTarget(tpl);
        }}
        renderContent={renderPreviewContent}
      />

      <UseTemplateModal
        opened={!!useTarget}
        template={useTarget}
        onClose={() => setUseTarget(null)}
        onCreated={(page) => {
          setUseTarget(null);
          onNavigateToPage(page);
        }}
      />
    </Stack>
  );
}
