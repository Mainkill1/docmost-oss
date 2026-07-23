import { Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { zod4Resolver } from "mantine-form-zod-resolver";
import { z } from "zod/v4";
import { useNavigate } from "react-router-dom";
import { useAtomValue } from "jotai";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { getSpaceUrl } from "@/lib/config.ts";
import { getApiErrorMessage } from "@/lib/api-error.ts";
import { useCreatePersonalSpaceMutation } from "@/features/personal-space/queries/personal-space-query.ts";
import { PrivateSpaceBadge } from "@/features/personal-space/components/private-space-badge.tsx";

interface CreatePersonalSpaceModalProps {
  opened: boolean;
  onClose: () => void;
}

const nameSchema = z.object({
  name: z.string().trim().min(2).max(100),
});
type NameValues = z.infer<typeof nameSchema>;

/** Derives the "{firstName}'s space" prefill, blank when the user is unnamed. */
function defaultSpaceName(fullName?: string | null): string {
  const firstName = fullName?.trim().split(/\s+/)[0];
  return firstName ? `${firstName}'s space` : "";
}

export default function CreatePersonalSpaceModal({
  opened,
  onClose,
}: CreatePersonalSpaceModalProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAtomValue(userAtom);
  const createMutation = useCreatePersonalSpaceMutation();

  const form = useForm<NameValues>({
    validate: zod4Resolver(nameSchema),
    initialValues: {
      name: defaultSpaceName(user?.name),
    },
  });

  const handleSubmit = async (values: NameValues) => {
    try {
      const space = await createMutation.mutateAsync({
        name: values.name.trim(),
      });
      onClose();
      navigate(getSpaceUrl(space.slug));
    } catch (err) {
      // Keep the modal open so the user can retry; surface the server's reason.
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to create personal space")),
        color: "red",
      });
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Create personal space")}
      closeButtonProps={{ "aria-label": t("Close") }}
    >
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="sm">
          <Group gap="xs">
            <PrivateSpaceBadge />
          </Group>
          {/* TODO(cleanroom): "promote/publish to a team space" graduation action
              that preserves history+comments and writes an audit event — needs a
              server move+audit endpoint the spec does not list. */}
          {/* TODO(cleanroom): "share a single personal page by link/role without
              moving it" (selective share-out) — needs server support beyond spec. */}
          <Text size="sm" c="dimmed">
            {t(
              "Yours: a private space only you can see. Keep drafts and personal notes here, separate from your team's shared spaces.",
            )}
          </Text>

          <TextInput
            withAsterisk
            label={t("Space name")}
            placeholder={t("e.g John's space")}
            variant="filled"
            data-autofocus
            errorProps={{ role: "alert" }}
            {...form.getInputProps("name")}
          />

          <Group justify="flex-end" mt="sm">
            <Button type="submit" loading={createMutation.isPending}>
              {t("Create")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
