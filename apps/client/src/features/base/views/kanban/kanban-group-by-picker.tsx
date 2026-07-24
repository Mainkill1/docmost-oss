import { useMemo } from "react";
import { Select } from "@mantine/core";
import { IconLayoutColumns } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useUpdateViewMutation } from "@/features/base/queries/use-base-mutations";
import type { ViewToolbarProps } from "@/features/base/registry/view-registry";
import { groupableProperties } from "./kanban-model";

/**
 * Kanban group-by picker — contributed to the shell toolbar via the view
 * registry's `ToolbarExtras` slot. Lets the user choose which select/status
 * property lanes the board. Changing the property resets lane order/visibility
 * (they reference the old property's choice ids) by clearing `choiceOrder` and
 * `hiddenChoiceIds` in the same view-config patch.
 */
export function KanbanGroupByPicker({ base, view }: ViewToolbarProps) {
  const { t } = useTranslation();
  const updateView = useUpdateViewMutation(base.pageId);
  const canEdit = base.permissions.canEdit;

  const options = useMemo(
    () =>
      groupableProperties(base.properties).map((p) => ({
        value: p.id,
        label: p.name,
      })),
    [base.properties],
  );

  const current = view.config.groupByPropertyId ?? null;

  return (
    <Select
      size="xs"
      leftSection={<IconLayoutColumns size={16} />}
      placeholder={t("Group by")}
      aria-label={t("Group by")}
      data={options}
      value={current}
      disabled={!canEdit || options.length === 0}
      allowDeselect={false}
      comboboxProps={{ withinPortal: true }}
      onChange={(value) => {
        if (!value || value === current) return;
        updateView.mutate({
          viewId: view.id,
          config: {
            groupByPropertyId: value,
            choiceOrder: [],
            hiddenChoiceIds: [],
          },
        });
      }}
      w={200}
    />
  );
}
