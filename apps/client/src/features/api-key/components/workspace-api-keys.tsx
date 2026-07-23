import { Alert, Card, Divider, Text } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { getAppName } from "@/lib/config.ts";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { RestrictApiKeysSetting } from "@/features/api-key/components/restrict-api-keys-setting.tsx";

interface WorkspaceApiKeysProps {
  /** Plan entitlement for the admin restriction control (see the setting). */
  isLicensed?: boolean;
}

/**
 * Workspace API management page (settings route `api-keys`), admins only —
 * renders nothing for non-admins. Surfaces the restrict-to-admins policy
 * toggle.
 *
 * The cross-user key listing is intentionally a placeholder: the documented
 * list endpoint returns only the caller's own keys, so a workspace-wide view
 * needs server support the spec does not provide (see TODO below).
 */
// TODO(cleanroom): render <ApiKeysTable showUserColumn /> here once a
// workspace-wide list endpoint exists that returns every user's keys with the
// `creator` profile populated. Today only a per-user list endpoint is defined.
export function WorkspaceApiKeys({ isLicensed }: WorkspaceApiKeysProps) {
  const { t } = useTranslation();
  const { isAdmin } = useUserRole();

  // The workspace management surface is admin-only; render nothing otherwise.
  if (!isAdmin) return null;

  return (
    <>
      <Helmet>
        <title>
          {t("API management")} - {getAppName()}
        </title>
      </Helmet>

      <SettingsTitle title={t("API management")} />

      <Text size="sm" c="dimmed" mb="md">
        {t("Govern how API keys are created and used across the workspace.")}
      </Text>

      <Card withBorder padding="lg" radius="md" mb="md">
        <RestrictApiKeysSetting isLicensed={isLicensed} />
      </Card>

      <Divider my="md" />

      <Alert color="gray" variant="light" icon={<IconInfoCircle size={18} />}>
        {t(
          "Workspace-wide key listing is not available in this build. Users manage their own keys from Account settings.",
        )}
      </Alert>
    </>
  );
}
