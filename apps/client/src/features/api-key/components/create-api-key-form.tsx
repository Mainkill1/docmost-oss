import { useMemo, useState } from "react";
import {
  Button,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { zod4Resolver } from "mantine-form-zod-resolver";
import { z } from "zod/v4";
import { useTranslation } from "react-i18next";
import { useDateFnsLocale } from "@/lib/date-locale.ts";
import { useCreateApiKeyMutation } from "@/features/api-key/queries/api-key-query.ts";
import { IApiKey } from "@/features/api-key/types/api-key.types.ts";
import {
  AccessLevel,
  buildExpiryPresetData,
  customExpiryMaxDate,
  customExpiryMinDate,
  DEFAULT_EXPIRY_PRESET,
  ExpiryPresetValue,
  resolveExpiresAt,
  scopesForAccessLevel,
} from "@/features/api-key/utils/api-key.utils.ts";

const schema = z.object({
  name: z.string().trim().min(1).max(100),
});

type FormValues = z.infer<typeof schema>;

interface CreateApiKeyFormProps {
  onSuccess: (created: IApiKey) => void;
  onCancel: () => void;
}

/**
 * The create-key form. Beyond the spec's name + expiration it adds an explicit
 * "Access level" segmented control (Full / Read-only) — a purely client-side
 * safety rail that constructs the `scopes` array the create endpoint already
 * accepts, letting a user mint a read-only token without any server change.
 */
export function CreateApiKeyForm({ onSuccess, onCancel }: CreateApiKeyFormProps) {
  const { t } = useTranslation();
  const locale = useDateFnsLocale();
  const createMutation = useCreateApiKeyMutation();

  const [preset, setPreset] = useState<ExpiryPresetValue>(DEFAULT_EXPIRY_PRESET);
  const [customDate, setCustomDate] = useState<string | null>(null);
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("full");

  const presetData = useMemo(
    () => buildExpiryPresetData(t, locale),
    [t, locale],
  );

  const form = useForm<FormValues>({
    validate: zod4Resolver(schema),
    initialValues: { name: "" },
  });

  const customInvalid = preset === "custom" && !customDate;

  const handleSubmit = async (values: FormValues) => {
    if (customInvalid) return;
    const created = await createMutation.mutateAsync({
      name: values.name.trim(),
      expiresAt: resolveExpiresAt(preset, customDate),
      scopes: scopesForAccessLevel(accessLevel),
    });
    form.reset();
    onSuccess(created);
  };

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Stack>
        <TextInput
          withAsterisk
          data-autofocus
          label={t("Name")}
          placeholder={t("e.g. CI deploy bot")}
          variant="filled"
          {...form.getInputProps("name")}
        />

        <Select
          label={t("Expiration")}
          data={presetData}
          value={preset}
          onChange={(value) =>
            setPreset((value as ExpiryPresetValue) ?? DEFAULT_EXPIRY_PRESET)
          }
          allowDeselect={false}
          comboboxProps={{ withinPortal: true }}
        />

        {preset === "custom" && (
          <DatePickerInput
            label={t("Custom expiration date")}
            placeholder={t("Pick a date")}
            value={customDate}
            onChange={setCustomDate}
            minDate={customExpiryMinDate()}
            maxDate={customExpiryMaxDate()}
            error={
              customInvalid ? t("Pick an expiration date") : undefined
            }
            popoverProps={{ withinPortal: true }}
          />
        )}

        <div>
          <Text size="sm" fw={500} mb={4}>
            {t("Access level")}
          </Text>
          <SegmentedControl
            fullWidth
            value={accessLevel}
            onChange={(value) => setAccessLevel(value as AccessLevel)}
            data={[
              { label: t("Full access"), value: "full" },
              { label: t("Read-only"), value: "read-only" },
            ]}
          />
          <Text size="xs" c="dimmed" mt={4}>
            {accessLevel === "read-only"
              ? t("This key can read content but cannot make any changes.")
              : t("This key can read and write across your content.")}
          </Text>
        </div>

        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onCancel}>
            {t("Cancel")}
          </Button>
          <Button
            type="submit"
            loading={createMutation.isPending}
            disabled={customInvalid}
          >
            {t("Create")}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
