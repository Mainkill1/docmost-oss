import React from "react";
import { useTranslation } from "react-i18next";
import { Button, Group, Paper, Text } from "@mantine/core";
import { IconDeviceFloppy, IconRotate } from "@tabler/icons-react";
import type { IBase, IBaseView } from "@/features/base/types/base.types";
import { useUpdateViewMutation } from "@/features/base/queries/use-base-mutations";
import { useViewDraft } from "./use-view-draft";
import { emptyRootGroup } from "./filter-utils";

/**
 * Bases — unsaved-draft banner (Work Unit G).
 *
 * Rendered only when the local draft's effective filter/sorts diverge from the
 * saved view. "Save to view" persists the effective filter+sorts onto the shared
 * view via `updateView` (a cleared filter is written as an empty AND group so
 * the shallow config patch overwrites the old one), then resets the draft so it
 * re-inherits the now-current baseline. "Discard" just resets the draft.
 */

interface ViewDraftBannerProps {
  base: IBase;
  view: IBaseView;
}

export function ViewDraftBanner({ base, view }: ViewDraftBannerProps) {
  const { t } = useTranslation();
  const { filter, sorts, isDirty, discard } = useViewDraft(base, view);
  const updateView = useUpdateViewMutation(base.pageId);

  if (!isDirty) return null;

  const canEdit = base.permissions?.canEdit ?? false;

  const saveToView = () => {
    updateView.mutate(
      {
        viewId: view.id,
        config: {
          // undefined = cleared → overwrite with an empty (match-all) group.
          filter: filter ?? emptyRootGroup(),
          sorts: sorts ?? [],
        },
      },
      { onSuccess: () => discard() },
    );
  };

  return (
    <Paper
      withBorder
      p="xs"
      mb="xs"
      radius="sm"
      bg="var(--mantine-color-blue-light)"
    >
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm">{t("You have unsaved changes to this view.")}</Text>
        <Group gap="xs" wrap="nowrap">
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconRotate size={14} />}
            onClick={discard}
          >
            {t("Discard")}
          </Button>
          {canEdit && (
            <Button
              size="compact-sm"
              leftSection={<IconDeviceFloppy size={14} />}
              loading={updateView.isPending}
              onClick={saveToView}
            >
              {t("Save to view")}
            </Button>
          )}
        </Group>
      </Group>
    </Paper>
  );
}
