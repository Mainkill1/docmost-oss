import { Group, Menu, Text, UnstyledButton } from "@mantine/core";
import {
  IconBrightnessFilled,
  IconBrush,
  IconChevronDown,
  IconLogout,
  IconSettings,
  IconUser,
  IconUserCircle,
  IconUsers,
} from "@tabler/icons-react";
import { useDisclosure } from "@mantine/hooks";
import { getSpaceUrl } from "@/lib/config.ts";
import { useHasFeature } from "@/lib/features";
import { Feature } from "@/lib/features";
import { usePersonalSpaceQuery } from "@/features/personal-space/queries/personal-space-query.ts";
import CreatePersonalSpaceModal from "@/features/personal-space/components/create-personal-space-modal.tsx";
import { useAtom } from "jotai";
import { currentUserAtom } from "@/features/user/atoms/current-user-atom.ts";
import { Link } from "react-router-dom";
import APP_ROUTE from "@/lib/app-route.ts";
import useAuth from "@/features/auth/hooks/use-auth.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { useTranslation } from "react-i18next";
import { AvatarIconType } from "@/features/attachments/types/attachment.types.ts";
import { ThemeMenu } from "@/features/theme/components/theme-menu.tsx";

export default function TopMenu() {
  const { t } = useTranslation();
  const [currentUser] = useAtom(currentUserAtom);
  const { logout } = useAuth();

  const user = currentUser?.user;
  const workspace = currentUser?.workspace;

  const hasPersonalSpaces = useHasFeature(Feature.PERSONAL_SPACES);
  const settingEnabled = workspace?.settings?.spaces?.allowPersonal === true;
  const { data: personalSpace } = usePersonalSpaceQuery(hasPersonalSpaces);
  const [createOpened, { open: openCreate, close: closeCreate }] =
    useDisclosure(false);

  if (!user || !workspace) {
    return <></>;
  }

  if (new URLSearchParams(window.location.search).get("embed") === "plane") {
    return null;
  }

  return (
    <>
      <Menu width={250} position="bottom-end" withArrow shadow={"lg"}>
        <Menu.Target>
          <UnstyledButton>
            <Group gap={7} wrap={"nowrap"}>
              <CustomAvatar
                avatarUrl={workspace?.logo}
                name={workspace?.name}
                variant="filled"
                size="sm"
                type={AvatarIconType.WORKSPACE_ICON}
              />
              <Text fw={500} size="sm" lh={1} mr={3} lineClamp={1}>
                {workspace?.name}
              </Text>
              <IconChevronDown size={16} />
            </Group>
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>{t("Workspace")}</Menu.Label>

          <Menu.Item
            component={Link}
            to={APP_ROUTE.SETTINGS.WORKSPACE.GENERAL}
            leftSection={<IconSettings size={16} />}
          >
            {t("Workspace settings")}
          </Menu.Item>

          <Menu.Item
            component={Link}
            to={APP_ROUTE.SETTINGS.WORKSPACE.MEMBERS}
            leftSection={<IconUsers size={16} />}
          >
            {t("Manage members")}
          </Menu.Item>

          <Menu.Divider />

          <Menu.Label>{t("Account")}</Menu.Label>
          <Menu.Item component={Link} to={APP_ROUTE.SETTINGS.ACCOUNT.PROFILE}>
            <Group wrap={"nowrap"}>
              <CustomAvatar
                size={"sm"}
                avatarUrl={user.avatarUrl}
                name={user.name}
              />

              <div style={{ width: 190 }}>
                <Text size="sm" fw={500} lineClamp={1}>
                  {user.name}
                </Text>
                <Text size="xs" c="dimmed" truncate="end">
                  {user.email}
                </Text>
              </div>
            </Group>
          </Menu.Item>
          <Menu.Item
            component={Link}
            to={APP_ROUTE.SETTINGS.ACCOUNT.PROFILE}
            leftSection={<IconUserCircle size={16} />}
          >
            {t("My profile")}
          </Menu.Item>

          <Menu.Item
            component={Link}
            to={APP_ROUTE.SETTINGS.ACCOUNT.PREFERENCES}
            leftSection={<IconBrush size={16} />}
          >
            {t("My preferences")}
          </Menu.Item>

          {personalSpace ? (
            <>
              <Menu.Divider />
              <Menu.Label>{t("Yours")}</Menu.Label>
              <Menu.Item
                component={Link}
                to={getSpaceUrl(personalSpace.slug)}
                leftSection={<IconUser size={16} />}
              >
                {t("Personal space")}
              </Menu.Item>
            </>
          ) : (
            hasPersonalSpaces &&
            settingEnabled && (
              <>
                <Menu.Divider />
                <Menu.Label>{t("Yours")}</Menu.Label>
                <Menu.Item
                  onClick={openCreate}
                  leftSection={<IconUser size={16} />}
                >
                  {t("Create personal space")}
                </Menu.Item>
              </>
            )
          )}

          <Menu.Sub>
            <Menu.Sub.Target>
              <Menu.Sub.Item leftSection={<IconBrightnessFilled size={16} />}>
                {t("Theme")}
              </Menu.Sub.Item>
            </Menu.Sub.Target>

            <Menu.Sub.Dropdown>
              <ThemeMenu />
            </Menu.Sub.Dropdown>
          </Menu.Sub>

          <Menu.Divider />

          <Menu.Item onClick={logout} leftSection={<IconLogout size={16} />}>
            {t("Logout")}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>

      <CreatePersonalSpaceModal opened={createOpened} onClose={closeCreate} />
    </>
  );
}
