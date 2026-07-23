import { useCallback, useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  NumberInput,
  Popover,
  Select,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  useAuditRetentionQuery,
  useUpdateAuditRetentionMutation,
} from "@/features/audit/queries/use-audit-queries.ts";
import {
  amountUnitToDays,
  daysToAmountUnit,
  DEFAULT_RETENTION_DAYS,
  RETENTION_UNITS,
} from "@/features/audit/utils/retention.ts";
import { RetentionUnit } from "@/features/audit/types.ts";

/**
 * Gear button + retention popover (spec §2.5). Fields initialise from the stored
 * value on open, reset on cancel/close, and Save only fires a request when the
 * computed day count actually differs from what's stored (no-op guard, spec §7).
 */
export function RetentionSettings() {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);

  const { data } = useAuditRetentionQuery();
  const updateMutation = useUpdateAuditRetentionMutation();

  const storedDays = data?.retentionDays ?? DEFAULT_RETENTION_DAYS;

  const [amount, setAmount] = useState<number | string>(1);
  const [unit, setUnit] = useState<RetentionUnit>("years");

  const syncFromStored = useCallback(() => {
    const { amount: a, unit: u } = daysToAmountUnit(storedDays);
    setAmount(a);
    setUnit(u);
  }, [storedDays]);

  const open = useCallback(() => {
    syncFromStored();
    setOpened(true);
  }, [syncFromStored]);

  const close = useCallback(() => {
    syncFromStored();
    setOpened(false);
  }, [syncFromStored]);

  const handleSave = useCallback(async () => {
    const numericAmount =
      typeof amount === "number" ? amount : parseInt(String(amount), 10);
    const days = amountUnitToDays(numericAmount, unit);

    if (days !== storedDays) {
      await updateMutation.mutateAsync(days);
    }
    setOpened(false);
  }, [amount, unit, storedDays, updateMutation]);

  const unitOptions = RETENTION_UNITS.map((u) => ({ value: u, label: t(u) }));

  return (
    <Popover
      opened={opened}
      onClose={close}
      position="bottom-end"
      width={260}
      withArrow
      trapFocus
      shadow="md"
    >
      <Popover.Target>
        <Tooltip label={t("Audit options")}>
          <ActionIcon
            variant="default"
            size="lg"
            aria-label={t("Audit options")}
            onClick={() => (opened ? close() : open())}
          >
            <IconSettings size={18} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>

      <Popover.Dropdown>
        <Stack gap="sm">
          <div>
            <Text fw={600} size="sm">
              {t("Retention window")}
            </Text>
            <Text size="xs" c="dimmed">
              {t("Entries past this age are cleared from the trail automatically.")}
            </Text>
          </div>

          <Group gap="xs" wrap="nowrap" align="flex-end">
            <NumberInput
              min={1}
              hideControls
              w={60}
              value={amount}
              onChange={(v) => setAmount(typeof v === "bigint" ? Number(v) : v)}
              aria-label={t("Retention length value")}
            />
            <Select
              data={unitOptions}
              value={unit}
              onChange={(v) => v && setUnit(v as RetentionUnit)}
              allowDeselect={false}
              aria-label={t("Retention time unit")}
            />
          </Group>

          <Group justify="flex-end" gap="xs">
            <Button variant="default" size="compact-sm" onClick={close}>
              {t("Cancel")}
            </Button>
            <Button
              size="compact-sm"
              loading={updateMutation.isPending}
              onClick={handleSave}
            >
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
