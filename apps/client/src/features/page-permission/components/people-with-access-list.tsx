import { useEffect, useMemo, useRef } from "react";
import { Anchor, Center, Group, Loader, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { PermissionMemberItem } from "@/features/page-permission/components/permission-member-item.tsx";
import {
  usePagePermissionMembersQuery,
  useRemovePageRestrictionMutation,
} from "@/features/page-permission/queries/page-permission-query.ts";
import {
  dedupeMembers,
  sortPermissionMembers,
} from "@/features/page-permission/utils/member-utils.ts";
import classes from "@/features/page-permission/components/page-permission.module.css";

interface PeopleWithAccessListProps {
  pageId: string;
  canManage: boolean;
}

/**
 * Scrollable, infinite-scroll list of users/groups with explicit access. A
 * bottom sentinel loads the next cursor page when it scrolls into view. Renders
 * nothing when there are no members. The current user is pinned first and
 * groups sort before individual users.
 */
export function PeopleWithAccessList({
  pageId,
  canManage,
}: PeopleWithAccessListProps) {
  const { t } = useTranslation();
  const currentUser = useAtomValue(userAtom);
  const removeRestrictionMutation = useRemovePageRestrictionMutation();

  const {
    data,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = usePagePermissionMembersQuery(pageId);

  const members = useMemo(() => {
    const flat = data?.pages.flatMap((page) => page.items) ?? [];
    return sortPermissionMembers(dedupeMembers(flat), currentUser?.id);
  }, [data, currentUser?.id]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasNextPage) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !isFetchingNextPage) {
        fetchNextPage();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const handleRemoveAll = () => {
    modals.openConfirmModal({
      title: t("Clear all access"),
      children: (
        <Text size="sm">
          {t(
            "This drops the restriction and reopens the page to everyone in the space. Proceed?",
          )}
        </Text>
      ),
      centered: true,
      labels: { confirm: t("Clear all"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => removeRestrictionMutation.mutate(pageId),
    });
  };

  if (isLoading) {
    return (
      <Center py="sm">
        <Loader size="sm" />
      </Center>
    );
  }

  // No members → the list section renders nothing.
  if (members.length === 0) return null;

  return (
    <Stack gap={4}>
      <Group justify="space-between">
        <Text size="sm" fw={500}>
          {t("Members with access")}
        </Text>
        {canManage && (
          <Anchor component="button" type="button" size="xs" c="red" onClick={handleRemoveAll}>
            {t("Clear all")}
          </Anchor>
        )}
      </Group>

      <div className={classes.membersScroll}>
        {members.map((member) => (
          <PermissionMemberItem
            key={`${member.type}:${member.id}`}
            pageId={pageId}
            member={member}
            canManage={canManage}
            isCurrentUser={
              member.type === "user" && member.id === currentUser?.id
            }
          />
        ))}

        <div ref={sentinelRef} className={classes.sentinel} />
        {isFetchingNextPage && (
          <Center py="xs">
            <Loader size="xs" />
          </Center>
        )}
      </div>
    </Stack>
  );
}
