import { Alert, Anchor, Group, Text } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { getAppName } from "@/lib/config.ts";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { workspaceAtom } from "@/features/user/atoms/current-user-atom.ts";
import { CreateApiKeyButton } from "@/features/api-key/components/create-api-key-button.tsx";
import { ApiKeysTable } from "@/features/api-key/components/api-keys-table.tsx";
import { McpHintBanner } from "@/features/api-key/components/mcp-hint-banner.tsx";

/**
 * Account-level API keys page (settings route `account/api-keys`): the caller's
 * own keys. Honors the workspace restrict-to-admins policy — a non-admin sees
 * an informational notice instead of the create button, while still being able
 * to view and manage any keys they already own.
 */
export function AccountApiKeys() {
  const { t } = useTranslation();
  const { isAdmin } = useUserRole();
  const [workspace] = useAtom(workspaceAtom);

  const restricted = workspace?.settings?.api?.restrictToAdmins === true;
  const canCreate = !restricted || isAdmin;

  return (
    <>
      <Helmet>
        <title>
          {t("API keys")} - {getAppName()}
        </title>
      </Helmet>

      <SettingsTitle title={t("API keys")} />

      <Text size="sm" c="dimmed" mb="md">
        {t(
          "Create long-lived tokens to call the API without interactive login.",
        )}
      </Text>

      <McpHintBanner />

      <Group justify="flex-end" mb="md">
        {canCreate ? (
          <CreateApiKeyButton />
        ) : (
          <Alert
            color="blue"
            variant="light"
            icon={<IconInfoCircle size={18} />}
            style={{ flex: 1 }}
          >
            {t(
              "An administrator has restricted API key creation to admins. Existing keys keep working.",
            )}
          </Alert>
        )}
      </Group>

      <ApiKeysTable />
    </>
  );
}
