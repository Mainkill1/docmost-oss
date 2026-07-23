import { ActionIcon, Menu, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconDots, IconPencil, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useRevokeApiKeyMutation } from "@/features/api-key/queries/api-key-query.ts";
import { RenameApiKeyModal } from "@/features/api-key/components/rename-api-key-modal.tsx";
import { IApiKey } from "@/features/api-key/types/api-key.types.ts";

interface ApiKeyActionMenuProps {
  apiKey: IApiKey;
}

/** Per-row overflow menu: Rename (update modal) and Revoke (destructive). */
export function ApiKeyActionMenu({ apiKey }: ApiKeyActionMenuProps) {
  const { t } = useTranslation();
  const revokeMutation = useRevokeApiKeyMutation();
  const [renameOpened, rename] = useDisclosure(false);

  const openRevokeModal = () =>
    modals.openConfirmModal({
      title: t("Revoke API key"),
      centered: true,
      children: (
        <Text size="sm">
          {t(
            'Revoking "{{name}}" is permanent and cannot be undone. Any application using this key will immediately stop working.',
            { name: apiKey.name },
          )}
        </Text>
      ),
      labels: { confirm: t("Revoke"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => revokeMutation.mutate({ apiKeyId: apiKey.id }),
    });

  return (
    <>
      <Menu
        shadow="xl"
        position="bottom-end"
        width={180}
        withArrow
        arrowPosition="center"
      >
        <Menu.Target>
          <ActionIcon
            variant="subtle"
            color="gray"
            aria-label={t("Actions for {{name}}", { name: apiKey.name })}
          >
            <IconDots size={20} stroke={2} />
          </ActionIcon>
        </Menu.Target>

        <Menu.Dropdown>
          <Menu.Item
            leftSection={<IconPencil size={16} stroke={2} />}
            onClick={rename.open}
          >
            {t("Rename")}
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item
            c="red"
            leftSection={<IconTrash size={16} stroke={2} />}
            onClick={openRevokeModal}
          >
            {t("Revoke")}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>

      <RenameApiKeyModal
        opened={renameOpened}
        apiKey={apiKey}
        onClose={rename.close}
      />
    </>
  );
}
