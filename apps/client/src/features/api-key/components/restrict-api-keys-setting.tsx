import React, { useEffect, useState } from "react";
import { Group, Switch, Text, Tooltip } from "@mantine/core";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import { workspaceAtom } from "@/features/user/atoms/current-user-atom.ts";
import { updateWorkspace } from "@/features/workspace/services/workspace-service.ts";
import { getApiErrorMessage } from "@/lib/api-error.ts";

interface RestrictApiKeysSettingProps {
  /**
   * Retained for call-site compatibility but ignored — this OSS fork ships the
   * control un-gated, so any incoming plan/license flag has no effect.
   */
  isLicensed?: boolean;
}

/**
 * Workspace-admin toggle: "Restrict API key creation to admins". Persists
 * through the shared workspace-update endpoint via the `restrictApiToAdmins`
 * field and reads the effective value back from
 * `workspace.settings.api.restrictToAdmins`. Optimistic with rollback on error.
 *
 * This fork ships the control un-gated: the plan/license entitlement is always
 * satisfied. The admin-only scope and the functional restrict-to-admins policy
 * are unaffected.
 */
export function RestrictApiKeysSetting(_props: RestrictApiKeysSettingProps = {}) {
  const { t } = useTranslation();
  const [workspace, setWorkspace] = useAtom(workspaceAtom);
  // Un-gated in this fork: the API-key restriction control is always available.
  const isLicensed = true;

  const enabled = workspace?.settings?.api?.restrictToAdmins === true;
  const [checked, setChecked] = useState(enabled);

  useEffect(() => {
    setChecked(enabled);
  }, [enabled]);

  const handleChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.currentTarget.checked;
    setChecked(next);
    try {
      const updated = await updateWorkspace({ restrictApiToAdmins: next });
      setWorkspace(updated);
    } catch (err) {
      setChecked(!next);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to update setting")),
        color: "red",
      });
    }
  };

  return (
    <Group justify="space-between" wrap="nowrap" gap="xl">
      <div>
        <Text size="md">{t("Restrict API key creation to admins")}</Text>
        <Text size="sm" c="dimmed">
          {t(
            "Only admins and owners can create new keys. Existing member keys keep working.",
          )}
        </Text>
      </div>

      <Tooltip
        label={t("Upgrade your plan to manage API key restrictions.")}
        disabled={isLicensed}
        refProp="rootRef"
      >
        <Switch
          aria-label={t("Restrict API key creation to admins")}
          checked={checked}
          disabled={!isLicensed}
          onChange={handleChange}
        />
      </Tooltip>
    </Group>
  );
}
