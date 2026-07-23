import { useEffect, useMemo, useState } from "react";
import { Button, Group, Modal, Select, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { IPage } from "@/features/page/types/page.types.ts";
import { useGetSpacesQuery } from "@/features/space/queries/space-query.ts";
import { ITemplate } from "@/features/template/types/template.types.ts";
import { useUseTemplateMutation } from "@/features/template/queries/template-query.ts";
import { templateTitle } from "@/features/template/utils/template.utils.ts";

interface UseTemplateModalProps {
  opened: boolean;
  onClose: () => void;
  template: ITemplate | null;
  /**
   * Called with the created page so the caller can navigate to it and insert
   * a sidebar tree node (§2.6 / §7 — insertion + broadcast are the caller's
   * job since it owns the tree state).
   */
  onCreated: (page: IPage) => void;
}

/**
 * Destination picker for the Use flow (§2.6). Picks a target space (defaulting
 * to the template's own space when set), then calls `/templates/use`.
 */
export function UseTemplateModal({
  opened,
  onClose,
  template,
  onCreated,
}: UseTemplateModalProps) {
  const { t } = useTranslation();
  const { data: spaces } = useGetSpacesQuery({ limit: 100 });
  const useMutation = useUseTemplateMutation();

  const [spaceId, setSpaceId] = useState<string | null>(null);

  useEffect(() => {
    if (opened) {
      // Default to the template's own space when it is space-scoped.
      setSpaceId(template?.spaceId ?? null);
    }
  }, [opened, template?.spaceId]);

  const spaceOptions = useMemo(
    () =>
      (spaces?.items ?? []).map((s) => ({ value: s.id, label: s.name })),
    [spaces?.items],
  );

  const confirm = () => {
    if (!template || !spaceId) return;
    // TODO(cleanroom): nesting under a parent page — swap this space Select for
    // the shared space/page destination-picker so `parentPageId` can be chosen.
    // The `/templates/use` body already carries `parentPageId?`; only the
    // shared picker UI is missing here.
    useMutation.mutate(
      { templateId: template.id, spaceId },
      {
        onSuccess: (page) => {
          onClose();
          onCreated(page);
        },
      },
    );
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Choose destination")}
      centered
    >
      <Stack gap="md">
        {template && (
          <Text size="sm" c="dimmed">
            {t("Create a new page from “{{title}}”.", {
              title: templateTitle(template.title, t),
            })}
          </Text>
        )}
        <Select
          label={t("Destination space")}
          placeholder={t("Select a space")}
          data={spaceOptions}
          value={spaceId}
          onChange={(v) => setSpaceId(v == null ? "" : String(v))}
          searchable
          comboboxProps={{ withinPortal: true }}
          nothingFoundMessage={t("No spaces found")}
        />
        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={confirm}
            disabled={!spaceId}
            loading={useMutation.isPending}
          >
            {t("Create page")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
