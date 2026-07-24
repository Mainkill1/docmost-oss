import { Box, Button, Group, Select, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { UserRole } from "@/lib/types.ts";
import { userRoleData } from "@/features/workspace/types/user-role-data.ts";
import { useCreateJoinLinkMutation } from "@/features/workspace/queries/workspace-query.ts";
import { CopyButton } from "@/components/common/copy-button";
import { useTranslation } from "react-i18next";
import { IJoinLink } from "@/features/workspace/types/workspace.types.ts";
import { IconLink } from "@tabler/icons-react";

// Turns an absolute invite link returned by the API into a link relative to the
// browser origin, matching the behaviour of the invites-table copy action.
function toShareableLink(inviteLink: string): string {
  const url = new URL(inviteLink);
  return `${window.location.origin}${url.pathname}${url.search}`;
}

export function WorkspaceJoinLinkForm() {
  const { t } = useTranslation();
  const [role, setRole] = useState<string>(UserRole.MEMBER);
  const [joinLink, setJoinLink] = useState<IJoinLink | null>(null);
  const createJoinLinkMutation = useCreateJoinLinkMutation();

  async function handleCreate() {
    const link = await createJoinLinkMutation.mutateAsync({
      role: role.toLowerCase(),
    });
    setJoinLink(link);
  }

  const shareableLink = joinLink ? toShareableLink(joinLink.inviteLink) : "";

  return (
    <Box maw="500" mx="auto">
      <Text fw={500}>{t("Create join link")}</Text>
      <Text c="dimmed" size="sm" mb="sm">
        {t(
          "Generate a shareable link that lets one person create an account at the selected role. No email is required and no email is sent.",
        )}
      </Text>

      <Select
        label={t("Select role")}
        placeholder={t("Choose a role")}
        variant="filled"
        data={userRoleData
          .filter((r) => r.value !== UserRole.OWNER)
          .map((r) => ({
            ...r,
            label: t(`${r.label}`),
            description: t(`${r.description}`),
          }))}
        value={role}
        allowDeselect={false}
        checkIconPosition="right"
        onChange={(value) => value && setRole(value)}
      />

      <Group mt="md">
        <Button
          leftSection={<IconLink size={16} />}
          onClick={handleCreate}
          loading={createJoinLinkMutation.isPending}
        >
          {t("Create join link")}
        </Button>
      </Group>

      {joinLink && (
        <Group mt="md" align="flex-end" wrap="nowrap">
          <TextInput
            style={{ flex: 1 }}
            variant="filled"
            label={t("Join link")}
            description={t("Single-use. Share it out-of-band.")}
            value={shareableLink}
            readOnly
          />
          <CopyButton value={shareableLink}>
            {({ copied, copy }) => (
              <Button color={copied ? "teal" : ""} onClick={copy}>
                {copied ? t("Copied") : t("Copy")}
              </Button>
            )}
          </CopyButton>
        </Group>
      )}
    </Box>
  );
}
