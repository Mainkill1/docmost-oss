import { Group, Switch, Text, Tooltip } from "@mantine/core";
import { useAtom } from "jotai";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import { workspaceAtom } from "@/features/user/atoms/current-user-atom.ts";
import { updateWorkspace } from "@/features/workspace/services/workspace-service.ts";
import { getApiErrorMessage } from "@/lib/api-error.ts";

/**
 * Workspace-admin control that governs whether members may provision their own
 * personal space. Backed by the shared workspace-update endpoint via the
 * `allowPersonalSpaces` field. This OSS fork ships personal spaces un-gated, so
 * the licensed-capability gate is always satisfied; the control remains
 * workspace-admin-only via the settings surface that mounts it.
 */
export default function PersonalSpaceSetting() {
  const { t } = useTranslation();
  const [workspace, setWorkspace] = useAtom(workspaceAtom);
  // Un-gated in this fork: the personal-spaces capability is always available.
  const isLicensed = true;

  const enabled = workspace?.settings?.spaces?.allowPersonal === true;
  const [checked, setChecked] = useState(enabled);

  useEffect(() => {
    setChecked(enabled);
  }, [enabled]);

  const handleChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.currentTarget.checked;
    setChecked(next);
    try {
      const updated = await updateWorkspace({ allowPersonalSpaces: next });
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
        <Text size="md">{t("Allow personal spaces")}</Text>
        <Text size="sm" c="dimmed">
          {t("Members can create their own personal space.")}
        </Text>
      </div>

      <Tooltip
        label={t("Upgrade your plan to enable personal spaces.")}
        disabled={isLicensed}
        refProp="rootRef"
      >
        <Switch
          aria-label={t("Allow personal spaces")}
          checked={checked}
          disabled={!isLicensed}
          onChange={handleChange}
        />
      </Tooltip>
    </Group>
  );
}
