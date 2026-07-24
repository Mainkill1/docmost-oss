import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Group,
  Modal,
  ScrollArea,
  Stack,
  TextInput,
} from "@mantine/core";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import { useUpdatePropertyMutation } from "@/features/base/queries/use-base-mutations";
import type {
  IBase,
  IBaseProperty,
  IBaseTypeOptions,
} from "@/features/base/types/base.types";

/**
 * Bases — edit-field modal (Work Unit — property UI).
 *
 * Rename a field and edit its `type_options` via the type's own `ConfigUI`
 * (Unit F). This flow does NOT change the property's type — that is the separate
 * `field-type-change` flow (which may spawn a conversion job). Save issues a
 * single `updateProperty({ propertyId, name?, typeOptions? })`.
 */
export function FieldConfigModal({
  base,
  property,
  opened,
  onClose,
}: {
  base: IBase;
  property: IBaseProperty;
  opened: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const updateProperty = useUpdatePropertyMutation(base.pageId);

  const [name, setName] = useState(property.name);
  const [typeOptions, setTypeOptions] = useState<IBaseTypeOptions>(
    property.typeOptions ?? {},
  );

  // Re-seed local state whenever a different property is opened / reopened.
  useEffect(() => {
    if (opened) {
      setName(property.name);
      setTypeOptions(property.typeOptions ?? {});
    }
  }, [opened, property.id, property.name, property.typeOptions]);

  const ConfigUI = getFieldDescriptor(property.type).ConfigUI;

  const save = () => {
    updateProperty.mutate(
      {
        propertyId: property.id,
        name: name.trim() || property.name,
        typeOptions,
      },
      { onSuccess: () => onClose() },
    );
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("Edit field")} centered>
      <ScrollArea.Autosize mah="60vh" type="auto">
        <Stack gap="sm">
          <TextInput
            label={t("Field name")}
            value={name}
            autoFocus
            onChange={(e) => setName(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && ConfigUI == null) save();
            }}
          />
          {ConfigUI && (
            <Stack gap="xs">
              <ConfigUI
                property={property}
                typeOptions={typeOptions}
                onChange={setTypeOptions}
              />
            </Stack>
          )}
          <Group justify="flex-end" gap="xs" mt="xs">
            <Button variant="subtle" color="gray" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button loading={updateProperty.isPending} onClick={save}>
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      </ScrollArea.Autosize>
    </Modal>
  );
}
