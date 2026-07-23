import { useEffect } from "react";
import { Button, Divider, Group, Modal, Stack, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { zod4Resolver } from "mantine-form-zod-resolver";
import { z } from "zod/v4";
import { useTranslation } from "react-i18next";
import { useUpdateApiKeyMutation } from "@/features/api-key/queries/api-key-query.ts";
import { IApiKey } from "@/features/api-key/types/api-key.types.ts";

const schema = z.object({
  name: z.string().trim().min(1).max(100),
});

type FormValues = z.infer<typeof schema>;

interface RenameApiKeyModalProps {
  opened: boolean;
  apiKey: IApiKey | null;
  onClose: () => void;
}

/** Single-field rename modal, pre-filled with the key's current name. */
export function RenameApiKeyModal({
  opened,
  apiKey,
  onClose,
}: RenameApiKeyModalProps) {
  const { t } = useTranslation();
  const updateMutation = useUpdateApiKeyMutation();

  const form = useForm<FormValues>({
    validate: zod4Resolver(schema),
    initialValues: { name: "" },
  });

  // Re-seed the field whenever a different key opens the modal.
  useEffect(() => {
    if (opened && apiKey) {
      form.setValues({ name: apiKey.name });
      form.resetDirty({ name: apiKey.name });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, apiKey?.id]);

  const handleSubmit = async (values: FormValues) => {
    if (!apiKey) return;
    await updateMutation.mutateAsync({
      apiKeyId: apiKey.id,
      name: values.name.trim(),
    });
    onClose();
  };

  return (
    <Modal
      opened={opened && !!apiKey}
      onClose={onClose}
      title={t("Rename API key")}
      closeButtonProps={{ "aria-label": t("Close") }}
    >
      <Divider size="xs" mb="md" />
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack>
          <TextInput
            withAsterisk
            data-autofocus
            label={t("Name")}
            variant="filled"
            {...form.getInputProps("name")}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" loading={updateMutation.isPending}>
              {t("Update")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
