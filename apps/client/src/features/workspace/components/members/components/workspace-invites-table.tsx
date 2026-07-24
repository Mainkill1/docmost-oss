import {
  Group,
  Table,
  Avatar,
  Text,
  Alert,
  Badge,
  Tooltip,
  ActionIcon,
} from "@mantine/core";
import { useWorkspaceInvitationsQuery } from "@/features/workspace/queries/workspace-query.ts";
import React from "react";
import { getUserRoleLabel } from "@/features/workspace/types/user-role-data.ts";
import InviteActionMenu from "@/features/workspace/components/members/components/invite-action-menu.tsx";
import { IconInfoCircle, IconLink } from "@tabler/icons-react";
import { timeAgo } from "@/lib/time.ts";
import useUserRole from "@/hooks/use-user-role.tsx";
import { useTranslation } from "react-i18next";
import Paginate from "@/components/common/paginate.tsx";
import { useCursorPaginate } from "@/hooks/use-cursor-paginate";
import { useClipboard } from "@/hooks/use-clipboard";
import { notifications } from "@mantine/notifications";
import { getInviteLink } from "@/features/workspace/services/workspace-service.ts";
import { isCloud } from "@/lib/config.ts";

function ExpiryBadge({ expiresAt }: { expiresAt?: string | null }) {
  const { t } = useTranslation();

  if (!expiresAt) {
    return (
      <Text fz="sm" c="dimmed">
        {t("Never")}
      </Text>
    );
  }

  const ms = new Date(expiresAt).getTime() - Date.now();

  if (ms <= 0) {
    return (
      <Badge variant="light" color="red">
        {t("Expired")}
      </Badge>
    );
  }

  const days = Math.ceil(ms / (24 * 60 * 60 * 1000));

  return (
    <Badge variant="light" color={days <= 1 ? "orange" : "gray"}>
      {t("Expires in {{count}} days", { count: days })}
    </Badge>
  );
}

export default function WorkspaceInvitesTable() {
  const { t } = useTranslation();
  const { cursor, goNext, goPrev } = useCursorPaginate();
  const { data, isLoading } = useWorkspaceInvitationsQuery({
    cursor,
    limit: 100,
  });
  const { isAdmin } = useUserRole();
  const clipboard = useClipboard();

  const handleCopyLink = async (invitationId: string) => {
    try {
      const link = await getInviteLink({ invitationId });
      const url = new URL(link.inviteLink);
      const inviteLink = `${window.location.origin}${url.pathname}${url.search}`;
      clipboard.copy(inviteLink);
      notifications.show({ message: t("Invite link copied") });
    } catch (err) {
      notifications.show({
        message: err["response"]?.data?.message,
        color: "red",
      });
    }
  };

  const showCopyLink = isAdmin && !isCloud();

  return (
    <>
      <Alert variant="light" color="blue" icon={<IconInfoCircle />}>
        {t(
          "Invited members who are yet to accept their invitation will appear here. Since email delivery is not configured, use Copy invite link to share a one-time, expiring invite.",
        )}
      </Alert>

      <Table.ScrollContainer minWidth={600}>
        <Table highlightOnHover verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t("Email")}</Table.Th>
              <Table.Th>{t("Role")}</Table.Th>
              <Table.Th>{t("Date")}</Table.Th>
              <Table.Th>{t("Expires")}</Table.Th>
              <Table.Th aria-label={t("Action")} />
            </Table.Tr>
          </Table.Thead>

          <Table.Tbody>
            {data?.items.map((invitation, index) => (
              <Table.Tr key={index}>
                <Table.Td>
                  <Group gap="sm" wrap="nowrap">
                    <Avatar name={invitation.email} color="initials" />
                    <div>
                      <Text fz="sm" fw={500}>
                        {invitation.email}
                      </Text>
                    </div>
                  </Group>
                </Table.Td>

                <Table.Td>{t(getUserRoleLabel(invitation.role))}</Table.Td>

                <Table.Td>{timeAgo(invitation.createdAt)}</Table.Td>

                <Table.Td>
                  <ExpiryBadge expiresAt={invitation.expiresAt} />
                </Table.Td>

                <Table.Td>
                  {isAdmin && (
                    <Group gap="xs" wrap="nowrap" justify="flex-end">
                      {showCopyLink && (
                        <Tooltip label={t("Copy invite link")} withArrow>
                          <ActionIcon
                            variant="light"
                            aria-label={t("Copy invite link")}
                            onClick={() => handleCopyLink(invitation.id)}
                          >
                            <IconLink size={18} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      <InviteActionMenu invitationId={invitation.id} />
                    </Group>
                  )}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      {data?.items.length > 0 && (
        <Paginate
          hasPrevPage={data?.meta?.hasPrevPage}
          hasNextPage={data?.meta?.hasNextPage}
          onNext={() => goNext(data?.meta?.nextCursor)}
          onPrev={goPrev}
        />
      )}
    </>
  );
}
