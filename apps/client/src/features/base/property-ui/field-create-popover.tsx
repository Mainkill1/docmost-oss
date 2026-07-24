import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Group,
  Popover,
  ScrollArea,
  Select,
  Stack,
  TextInput,
} from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import {
  getAllFieldDescriptors,
  getFieldDescriptor,
} from "@/features/base/registry/field-registry";
import { useCreatePropertyMutation } from "@/features/base/queries/use-base-mutations";
import type {
  BasePropertyType,
  IBase,
  IBaseTypeOptions,
} from "@/features/base/types/base.types";

/**
 * Bases — "+ Add field" popover (Work Unit — property UI).
 *
 * Name input + a type picker (icon + label, from the field registry) + the
 * selected type's `ConfigUI` for defaultable options. Reuses Unit F's per-type
 * ConfigUI — it does not reimplement any per-type option editor. Submitting
 * calls the (optimistic) create-property mutation.
 */

/** Initial `type_options` for a freshly picked type (F's factory, or empty). */
export function defaultsFor(type: BasePropertyType): IBaseTypeOptions {
  return getFieldDescriptor(type).defaultTypeOptions?.() ?? {};
}

/** Shared type picker: a Select rendering each type's icon + i18n label. */
export function FieldTypeSelect({
  value,
  onChange,
  label,
}: {
  value: BasePropertyType;
  onChange: (type: BasePropertyType) => void;
  label?: string;
}) {
  const { t } = useTranslation();
  const descriptors = useMemo(() => getAllFieldDescriptors(), []);
  const byType = useMemo(
    () => new Map(descriptors.map((d) => [d.type, d])),
    [descriptors],
  );

  const data = descriptors.map((d) => ({
    value: d.type,
    label: t(d.label),
  }));

  return (
    <Select
      label={label ?? t("Type")}
      data={data}
      value={value}
      allowDeselect={false}
      searchable
      comboboxProps={{ withinPortal: true }}
      onChange={(v) => v && onChange(v as BasePropertyType)}
      renderOption={({ option }) => {
        const d = byType.get(option.value as BasePropertyType);
        const Icon = d?.icon;
        return (
          <Group gap={8} wrap="nowrap">
            {Icon ? <Icon size={14} /> : null}
            <span>{option.label}</span>
          </Group>
        );
      }}
    />
  );
}

export function FieldCreatePopover({ base }: { base: IBase }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<BasePropertyType>("text");
  const [typeOptions, setTypeOptions] = useState<IBaseTypeOptions>(() =>
    defaultsFor("text"),
  );

  const createProperty = useCreatePropertyMutation(base.pageId);
  const ConfigUI = getFieldDescriptor(type).ConfigUI;

  const reset = () => {
    setName("");
    setType("text");
    setTypeOptions(defaultsFor("text"));
  };

  const pickType = (next: BasePropertyType) => {
    setType(next);
    // Reset options to the new type's defaults — options are type-specific.
    setTypeOptions(defaultsFor(next));
  };

  const submit = () => {
    createProperty.mutate(
      {
        name: name.trim() || t("Untitled"),
        type,
        typeOptions,
      },
      { onSuccess: () => setOpened(false) },
    );
  };

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      withArrow
      shadow="md"
      trapFocus
      onClose={reset}
    >
      <Popover.Target>
        <Button
          size="compact-sm"
          variant="subtle"
          color="gray"
          leftSection={<IconPlus size={14} />}
          onClick={() => setOpened((o) => !o)}
        >
          {t("Add field")}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <ScrollArea.Autosize mah={460} type="auto">
          <Stack gap="sm" w={280}>
            <TextInput
              label={t("Field name")}
              placeholder={t("Untitled")}
              value={name}
              autoFocus
              onChange={(e) => setName(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
              }}
            />
            <FieldTypeSelect value={type} onChange={pickType} />
            {ConfigUI && (
              <Stack gap="xs">
                <ConfigUI typeOptions={typeOptions} onChange={setTypeOptions} />
              </Stack>
            )}
            <Group justify="flex-end" gap="xs">
              <Button
                size="compact-sm"
                variant="subtle"
                color="gray"
                onClick={() => setOpened(false)}
              >
                {t("Cancel")}
              </Button>
              <Button
                size="compact-sm"
                loading={createProperty.isPending}
                onClick={submit}
              >
                {t("Add field")}
              </Button>
            </Group>
          </Stack>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}
