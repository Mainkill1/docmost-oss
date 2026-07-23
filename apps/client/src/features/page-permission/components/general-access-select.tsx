import { Select, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  useRemovePageRestrictionMutation,
  useRestrictPageMutation,
} from "@/features/page-permission/queries/page-permission-query.ts";
import {
  IPageRestrictionInfo,
  PageGeneralAccess,
} from "@/features/page-permission/types/page-permission.types.ts";

interface GeneralAccessSelectProps {
  pageId: string;
  info: IPageRestrictionInfo;
}

/**
 * Open vs restricted base-state selector for the page's own access. Disabled
 * unless the viewer can manage. When a restriction is inherited but not direct,
 * the open option instead reads "Limited by an ancestor" to reflect that the
 * base state is already constrained higher up the tree.
 */
export function GeneralAccessSelect({ pageId, info }: GeneralAccessSelectProps) {
  const { t } = useTranslation();
  const restrictMutation = useRestrictPageMutation();
  const removeRestrictionMutation = useRemovePageRestrictionMutation();

  const value: PageGeneralAccess = info.hasDirectRestriction
    ? "restricted"
    : "open";

  const openLabel =
    info.hasInheritedRestriction && !info.hasDirectRestriction
      ? t("Limited by an ancestor")
      : t("Open to the space");

  const disabled =
    !info.userAccess.canManage ||
    restrictMutation.isPending ||
    removeRestrictionMutation.isPending;

  const handleChange = (next: string | null) => {
    if (!next || next === value) return;
    if (next === "restricted") {
      restrictMutation.mutate(pageId);
    } else {
      removeRestrictionMutation.mutate(pageId);
    }
  };

  const caption =
    value === "restricted"
      ? t("Only the members and groups you list here will be able to open this page.")
      : info.hasInheritedRestriction
        ? t("This page sets no rule of its own and simply follows the limit placed on an ancestor.")
        : t("Anyone in the space may open this page, based on the role they hold in the space.");

  return (
    <Stack gap={4}>
      <Select
        label={t("Baseline access")}
        data={[
          { value: "open", label: openLabel },
          { value: "restricted", label: t("Restricted to chosen members") },
        ]}
        value={value}
        onChange={handleChange}
        disabled={disabled}
        allowDeselect={false}
        checkIconPosition="right"
        variant="filled"
      />
      <Text size="xs" c="dimmed">
        {caption}
      </Text>
    </Stack>
  );
}
