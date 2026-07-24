import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Group,
  Modal,
  ScrollArea,
  Stack,
} from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import { useUpdatePropertyMutation } from "@/features/base/queries/use-base-mutations";
import type {
  BasePropertyType,
  IBase,
  IBaseProperty,
  IBaseTypeOptions,
} from "@/features/base/types/base.types";
import { FieldTypeSelect, defaultsFor } from "./field-create-popover";

/**
 * Bases — change-field-type modal (Work Unit — property UI).
 *
 * Pick a new type + the target type's `ConfigUI`, with a warning that existing
 * cell values will be converted and some may be cleared. Confirm issues
 * `updateProperty({ propertyId, type, typeOptions })`; the response may carry a
 * `jobId` meaning a background conversion (Unit H) is running — the header then
 * shows a "converting" badge until a schema-bump refetch clears `pendingType`.
 */
export function FieldTypeChangeModal({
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

  const [type, setType] = useState<BasePropertyType>(property.type);
  const [typeOptions, setTypeOptions] = useState<IBaseTypeOptions>(
    property.typeOptions ?? {},
  );

  useEffect(() => {
    if (opened) {
      setType(property.type);
      setTypeOptions(property.typeOptions ?? {});
    }
  }, [opened, property.id, property.type, property.typeOptions]);

  const pickType = (next: BasePropertyType) => {
    setType(next);
    // Keep the current options only when the type is unchanged; otherwise the
    // stored options belong to the old type — seed the new type's defaults.
    setTypeOptions(
      next === property.type ? property.typeOptions ?? {} : defaultsFor(next),
    );
  };

  const ConfigUI = getFieldDescriptor(type).ConfigUI;
  const changed = type !== property.type;

  const confirm = () => {
    updateProperty.mutate(
      { propertyId: property.id, type, typeOptions },
      {
        onSuccess: (res) => {
          if (res.jobId) {
            notifications.show({
              message: t("Converting existing values…"),
              color: "yellow",
            });
          }
          onClose();
        },
      },
    );
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("Change field type")} centered>
      <ScrollArea.Autosize mah="60vh" type="auto">
        <Stack gap="sm">
          <FieldTypeSelect value={type} onChange={pickType} label={t("New type")} />
          {ConfigUI && (
            <Stack gap="xs">
              <ConfigUI typeOptions={typeOptions} onChange={setTypeOptions} />
            </Stack>
          )}
          {changed && (
            <Alert
              variant="light"
              color="yellow"
              icon={<IconAlertTriangle size={16} />}
            >
              {t(
                "Existing values in this column will be converted to the new type. Values that cannot be converted will be cleared.",
              )}
            </Alert>
          )}
          <Group justify="flex-end" gap="xs" mt="xs">
            <Button variant="subtle" color="gray" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button
              color={changed ? "yellow" : undefined}
              loading={updateProperty.isPending}
              disabled={!changed}
              onClick={confirm}
            >
              {t("Change type")}
            </Button>
          </Group>
        </Stack>
      </ScrollArea.Autosize>
    </Modal>
  );
}
