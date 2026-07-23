import { Badge, Group, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { IconGroupCircle } from "@/components/icons/icon-people-circle.tsx";
import { MemberRoleMenu } from "@/features/page-permission/components/member-role-menu.tsx";
import { getPageRoleLabel } from "@/features/page-permission/data/role-options.ts";
import { IPagePermissionMember } from "@/features/page-permission/types/page-permission.types.ts";
import classes from "@/features/page-permission/components/page-permission.module.css";

interface PermissionMemberItemProps {
  pageId: string;
  member: IPagePermissionMember;
  canManage: boolean;
  isCurrentUser: boolean;
}

/**
 * One row in the people-with-access list. The current user's own row is
 * labelled "(You)" and its role is read-only (self-management is disabled).
 * Groups show a member count + optional default-group flag.
 */
export function PermissionMemberItem({
  pageId,
  member,
  canManage,
  isCurrentUser,
}: PermissionMemberItemProps) {
  const { t } = useTranslation();

  const secondary =
    member.type === "user"
      ? member.email
      : t("{{count}} people in this group", { count: member.memberCount });

  const roleIsEditable = canManage && !isCurrentUser;

  return (
    <div className={classes.memberRow}>
      <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
        {member.type === "user" ? (
          <CustomAvatar
            avatarUrl={member.avatarUrl ?? undefined}
            name={member.name}
            size={32}
          />
        ) : (
          <IconGroupCircle />
        )}
        <div style={{ minWidth: 0 }}>
          <Group gap={6} wrap="nowrap">
            <Text size="sm" fw={500} lineClamp={1}>
              {member.name}
            </Text>
            {isCurrentUser && (
              <Text size="sm" c="dimmed">
                {t("(You)")}
              </Text>
            )}
            {member.type === "group" && member.isDefault && (
              <Badge size="xs" variant="light" color="gray">
                {t("Default")}
              </Badge>
            )}
          </Group>
          <Text size="xs" c="dimmed" lineClamp={1}>
            {secondary}
          </Text>
        </div>
      </Group>

      {roleIsEditable ? (
        <MemberRoleMenu pageId={pageId} member={member} />
      ) : (
        <Text size="sm" c="dimmed">
          {t(getPageRoleLabel(member.role))}
        </Text>
      )}
    </div>
  );
}
