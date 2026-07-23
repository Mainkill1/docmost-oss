import { Center, Divider, Loader, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { usePagePermissionCapability } from "@/features/page-permission/hooks/use-page-permission-capability.ts";
import { usePageRestrictionInfoQuery } from "@/features/page-permission/queries/page-permission-query.ts";
import { PermissionUpsell } from "@/features/page-permission/components/permission-upsell.tsx";
import { EffectiveAccessSummary } from "@/features/page-permission/components/effective-access-summary.tsx";
import { InheritedRestrictionBanner } from "@/features/page-permission/components/inherited-restriction-banner.tsx";
import { GeneralAccessSelect } from "@/features/page-permission/components/general-access-select.tsx";
import { AddMembersRow } from "@/features/page-permission/components/add-members-row.tsx";
import { PeopleWithAccessList } from "@/features/page-permission/components/people-with-access-list.tsx";

interface PageAccessPanelProps {
  /** Internal page UUID (not the slug). */
  pageId: string | undefined;
}

/**
 * The Access-tab content: capability gate → loading guard → management panel.
 *
 * The panel is self-contained and can be mounted inside the shared Share modal
 * (alongside the existing Publish tab) during a later integration step; it owns
 * no toolbar/menu/route wiring itself.
 */
export function PageAccessPanel({ pageId }: PageAccessPanelProps) {
  const { t } = useTranslation();
  const hasCapability = usePagePermissionCapability();
  const { data: info, isLoading, isError } = usePageRestrictionInfoQuery(
    pageId,
    hasCapability,
  );

  if (!hasCapability) {
    return <PermissionUpsell />;
  }

  if (isError) {
    return (
      <Text size="sm" c="dimmed" ta="center" py="lg">
        {t("Couldn't load page access. Please try again.")}
      </Text>
    );
  }

  // Restriction info + a real page id must resolve before the panel renders.
  if (!pageId || isLoading || !info) {
    return (
      <Center py="lg">
        <Loader size="sm" />
      </Center>
    );
  }

  const showManagePeople = info.hasDirectRestriction;
  const showAddMembers = info.hasDirectRestriction && info.userAccess.canManage;

  return (
    <Stack gap="md">
      <EffectiveAccessSummary info={info} />

      {info.hasInheritedRestriction && info.inheritedFrom && (
        <InheritedRestrictionBanner ancestor={info.inheritedFrom} />
      )}

      <GeneralAccessSelect pageId={pageId} info={info} />

      {(showAddMembers || showManagePeople) && <Divider />}

      {showAddMembers && <AddMembersRow pageId={pageId} />}

      {showManagePeople && (
        <PeopleWithAccessList
          pageId={pageId}
          canManage={info.userAccess.canManage}
        />
      )}
    </Stack>
  );
}
