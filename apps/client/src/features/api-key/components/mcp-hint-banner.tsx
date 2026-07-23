import { Alert, Anchor, Text } from "@mantine/core";
import { IconRobot } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { workspaceAtom } from "@/features/user/atoms/current-user-atom.ts";

/**
 * Optional, self-contained informational banner shown on the account screen
 * when the workspace has an MCP/AI integration enabled — pointing users who are
 * minting keys at the MCP server. Independent of core key management; renders
 * nothing when MCP is off.
 */
export function McpHintBanner() {
  const { t } = useTranslation();
  const [workspace] = useAtom(workspaceAtom);

  if (!workspace?.mcpEnabled) return null;

  return (
    <Alert
      color="blue"
      variant="light"
      icon={<IconRobot size={18} />}
      title={t("Using this key with the MCP server")}
      mb="md"
    >
      <Text size="sm">
        {t(
          "This workspace exposes an MCP endpoint. Use an API key here as the bearer credential when connecting an AI client.",
        )}{" "}
        {/* TODO(cleanroom): surface the resolved MCP server URL once the server
            exposes it in workspace settings; the spec does not provide it. */}
        <Anchor href="#" target="_blank" rel="noreferrer">
          {t("Learn more")}
        </Anchor>
      </Text>
    </Alert>
  );
}
