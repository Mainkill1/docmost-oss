import { Button, Menu, Stack, Text } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  useRemovePagePermissionMutation,
  useUpdatePagePermissionMutation,
} from "@/features/page-permission/queries/page-permission-query.ts";
import {
  getPageRoleLabel,
  pagePermissionRoleOptions,
} from "@/features/page-permission/data/role-options.ts";
import {
  IPagePermissionMember,
  PageAccessRole,
} from "@/features/page-permission/types/page-permission.types.ts";

interface MemberRoleMenuProps {
  pageId: string;
  member: IPagePermissionMember;
}

/** Per-row role dropdown: pick a role (immediate) or remove access (confirmed). */
export function MemberRoleMenu({ pageId, member }: MemberRoleMenuProps) {
  const { t } = useTranslation();
  const updateMutation = useUpdatePagePermissionMutation();
  const removeMutation = useRemovePagePermissionMutation();

  const target =
    member.type === "user"
      ? { userId: member.id }
      : { groupId: member.id };

  const handleRoleChange = (role: PageAccessRole) => {
    if (role === member.role) return;
    updateMutation.mutate({ pageId, role, ...target });
  };

  const handleRemove = () => {
    const ids =
      member.type === "user"
        ? { userIds: [member.id] }
        : { groupIds: [member.id] };
    modals.openConfirmModal({
      title: t("Revoke access"),
      children: (
        <Text size="sm">
          {t(
            "Do you want to take away this member's access to the page?",
          )}
        </Text>
      ),
      centered: true,
      labels: { confirm: t("Revoke"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => removeMutation.mutate({ pageId, ...ids }),
    });
  };

  return (
    <Menu shadow="md" position="bottom-end" width={240} withArrow>
      <Menu.Target>
        <Button
          variant="subtle"
          color="gray"
          size="compact-sm"
          rightSection={<IconChevronDown size={14} />}
        >
          {t(getPageRoleLabel(member.role))}
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        {pagePermissionRoleOptions.map((option) => (
          <Menu.Item
            key={option.value}
            onClick={() => handleRoleChange(option.value)}
          >
            <Stack gap={0}>
              <Text size="sm">{t(option.label)}</Text>
              <Text size="xs" c="dimmed">
                {t(option.description)}
              </Text>
            </Stack>
          </Menu.Item>
        ))}
        <Menu.Divider />
        <Menu.Item color="red" onClick={handleRemove}>
          {t("Revoke access")}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
