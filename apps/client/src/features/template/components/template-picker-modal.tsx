import { ReactNode, useMemo, useState } from "react";
import {
  Anchor,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconFileText, IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { IPage } from "@/features/page/types/page.types.ts";
import { useGetSpacesQuery } from "@/features/space/queries/space-query.ts";
import { ITemplate } from "@/features/template/types/template.types.ts";
import {
  useTemplatesQuery,
  useUseTemplateMutation,
} from "@/features/template/queries/template-query.ts";
import {
  deriveTemplateTier,
  personalSpaceResolver,
  templateMatchesQuery,
  templateScopeLabel,
  templateTitle,
} from "@/features/template/utils/template.utils.ts";
import { TemplateScopeBadge } from "@/features/template/components/template-scope-badge.tsx";
import { TemplatePreviewModal } from "@/features/template/components/template-preview-modal.tsx";

type PickerScope = "space" | "all";

interface TemplatePickerModalProps {
  opened: boolean;
  onClose: () => void;
  /** The space this picker was opened from; drives immediate use (§2.5). */
  spaceId: string;
  onNavigateToPage: (page: IPage) => void;
  /** "Browse all templates" → full gallery. */
  onBrowseAll: () => void;
  onNavigateToEditor?: (templateId: string) => void;
  renderPreviewContent?: (template: ITemplate) => ReactNode;
}

/**
 * Compact in-context picker opened from a space (§2.5). Loads either the
 * space's templates or all accessible templates (segmented toggle, defaulting
 * to "This space"), with a debounced client-side title filter over the loaded
 * set. Because a space context is always present here, "Use" creates the page
 * in that space immediately and navigates to it.
 */
export function TemplatePickerModal({
  opened,
  onClose,
  spaceId,
  onNavigateToPage,
  onBrowseAll,
  onNavigateToEditor,
  renderPreviewContent,
}: TemplatePickerModalProps) {
  const { t } = useTranslation();
  const [scope, setScope] = useState<PickerScope>("space");
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 200);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const listSpaceId = scope === "space" ? spaceId : undefined;
  const { data, isLoading } = useTemplatesQuery(listSpaceId);
  const useMutation = useUseTemplateMutation();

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

  const rows = useMemo(() => {
    const all = data?.pages.flatMap((p) => p.items) ?? [];
    return all.filter((tpl) => templateMatchesQuery(tpl, debounced));
  }, [data, debounced]);

  const useTemplate = (template: ITemplate) => {
    // Space context present → create here and go (§2.5).
    useMutation.mutate(
      { templateId: template.id, spaceId },
      {
        onSuccess: (page) => {
          setPreviewId(null);
          onClose();
          onNavigateToPage(page);
        },
      },
    );
  };

  return (
    <>
      <Modal
        opened={opened && !previewId}
        onClose={onClose}
        title={t("Use a template")}
        size="md"
      >
        <Stack gap="sm">
          <TextInput
            data-autofocus
            leftSection={<IconSearch size={16} />}
            placeholder={t("Search templates")}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
          />
          <SegmentedControl
            value={scope}
            onChange={(v) => setScope(v as PickerScope)}
            data={[
              { value: "space", label: t("This space") },
              { value: "all", label: t("All templates") },
            ]}
            fullWidth
            size="xs"
          />

          {isLoading ? (
            <Center py="lg">
              <Loader size="sm" />
            </Center>
          ) : rows.length === 0 ? (
            <Center py="lg">
              <Text c="dimmed" size="sm">
                {t("No templates found")}
              </Text>
            </Center>
          ) : (
            <Stack gap={4}>
              {rows.map((tpl) => {
                const tier = deriveTemplateTier(tpl, isPersonalSpace);
                return (
                  <Group
                    key={tpl.id}
                    justify="space-between"
                    wrap="nowrap"
                    gap="sm"
                    p="xs"
                    style={{ borderRadius: 6 }}
                  >
                    <UnstyledButton
                      onClick={() => setPreviewId(tpl.id)}
                      style={{ flex: 1, minWidth: 0 }}
                    >
                      <Group gap="sm" wrap="nowrap">
                        <Text size="lg" component="span" lh={1} aria-hidden>
                          {tpl.icon || <IconFileText size={18} stroke={1.5} />}
                        </Text>
                        <div style={{ minWidth: 0 }}>
                          <Text size="sm" fw={500} lineClamp={1}>
                            {templateTitle(tpl.title, t)}
                          </Text>
                          <TemplateScopeBadge
                            tier={tier}
                            spaceName={
                              tpl.spaceId
                                ? spaceNameById.get(tpl.spaceId)
                                : undefined
                            }
                          />
                        </div>
                      </Group>
                    </UnstyledButton>
                    <Button
                      size="xs"
                      variant="light"
                      loading={
                        useMutation.isPending &&
                        useMutation.variables?.templateId === tpl.id
                      }
                      onClick={() => useTemplate(tpl)}
                    >
                      {t("Use")}
                    </Button>
                  </Group>
                );
              })}
            </Stack>
          )}

          <Group justify="flex-start" mt="xs">
            <Anchor
              size="sm"
              onClick={() => {
                onClose();
                onBrowseAll();
              }}
            >
              {t("Browse all templates")}
            </Anchor>
          </Group>
        </Stack>
      </Modal>

      <TemplatePreviewModal
        opened={!!previewId}
        templateId={previewId}
        onClose={() => setPreviewId(null)}
        onEdit={
          onNavigateToEditor
            ? (tpl) => {
                setPreviewId(null);
                onClose();
                onNavigateToEditor(tpl.id);
              }
            : undefined
        }
        onUse={(tpl) => useTemplate(tpl)}
        renderContent={renderPreviewContent}
      />
    </>
  );
}
