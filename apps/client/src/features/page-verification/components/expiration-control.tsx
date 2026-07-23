import { useMemo } from "react";
import {
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useTranslation } from "react-i18next";
import {
  ExpirationDraft,
  ExpiryMode,
  PeriodUnit,
  PERIOD_UNITS,
} from "@/features/page-verification/types";
import {
  clampAmountToUnit,
  computeNextDue,
  isPeriodAmountValid,
  minFixedDateStr,
  PERIOD_LIMITS,
} from "@/features/page-verification/utils/expiration";
import {
  formatLongDate,
  formatShortDate,
} from "@/features/page-verification/utils/list-format";

interface ExpirationControlProps {
  value: ExpirationDraft;
  onChange: (draft: ExpirationDraft) => void;
  /** Base date for the "next due" preview — the last verified time in Manage. */
  baseDate?: Date;
}

const UNIT_LABEL_KEYS: Record<PeriodUnit, string> = {
  day: "Days",
  week: "Weeks",
  month: "Months",
  year: "Years",
};

export function ExpirationControl({
  value,
  onChange,
  baseDate = new Date(),
}: ExpirationControlProps) {
  const { t } = useTranslation();

  const unitOptions = useMemo(
    () =>
      PERIOD_UNITS.map((u) => ({ value: u, label: t(UNIT_LABEL_KEYS[u]) })),
    [t],
  );

  const amountValid = isPeriodAmountValid(value.periodAmount, value.periodUnit);
  const unitMax = PERIOD_LIMITS[value.periodUnit].max;

  function setMode(mode: ExpiryMode) {
    onChange({ ...value, mode });
  }

  function setAmount(amount: number) {
    onChange({ ...value, periodAmount: amount });
  }

  function setUnit(unit: PeriodUnit) {
    // Switching units clamps an over-limit amount down to the new max.
    onChange({
      ...value,
      periodUnit: unit,
      periodAmount: clampAmountToUnit(value.periodAmount, unit),
    });
  }

  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        {t("Expiry schedule")}
      </Text>

      <SegmentedControl
        fullWidth
        value={value.mode}
        onChange={(v) => setMode(v as ExpiryMode)}
        data={[
          { value: "period", label: t("Interval") },
          { value: "fixed", label: t("Specific date") },
          { value: "indefinite", label: t("Never") },
        ]}
      />

      {value.mode === "period" && (
        <>
          <Group grow align="flex-start">
            <NumberInput
              value={Number.isNaN(value.periodAmount) ? "" : value.periodAmount}
              onChange={(v) => setAmount(typeof v === "number" ? v : NaN)}
              min={1}
              max={unitMax}
              step={1}
              allowDecimal={false}
              clampBehavior="strict"
              aria-label={t("Number")}
            />
            <Select
              data={unitOptions}
              value={value.periodUnit}
              onChange={(v) => v && setUnit(v as PeriodUnit)}
              allowDeselect={false}
              comboboxProps={{ withinPortal: true }}
            />
          </Group>
          {amountValid ? (
            <Text size="xs" c="dimmed">
              {t(
                "Repeats every {{amount}} {{unit}} · Next check {{date}}",
                {
                  amount: value.periodAmount,
                  unit: t(UNIT_LABEL_KEYS[value.periodUnit]).toLowerCase(),
                  date: formatShortDate(
                    computeNextDue(
                      baseDate,
                      value.periodAmount,
                      value.periodUnit,
                    ).toISOString(),
                  ),
                },
              )}
            </Text>
          ) : (
            <Text size="xs" c="red">
              {t("Can't be more than {{max}} {{unit}}", {
                max: unitMax,
                unit: t(UNIT_LABEL_KEYS[value.periodUnit]).toLowerCase(),
              })}
            </Text>
          )}
        </>
      )}

      {value.mode === "fixed" && (
        <>
          <DatePickerInput
            value={value.fixedExpiresAt}
            onChange={(v) => onChange({ ...value, fixedExpiresAt: v })}
            minDate={minFixedDateStr()}
            placeholder={t("Choose a date")}
            popoverProps={{ withinPortal: true }}
          />
          <Text size="xs" c="dimmed">
            {value.fixedExpiresAt
              ? t(
                  "Lapses on {{date}}. Confirming again keeps the same deadline.",
                  {
                    date: formatLongDate(
                      `${value.fixedExpiresAt.slice(0, 10)}T00:00:00`,
                    ),
                  },
                )
              : t("Confirming again keeps the same deadline.")}
          </Text>
        </>
      )}

      {value.mode === "indefinite" && (
        <Text size="xs" c="dimmed">
          {t("This never lapses. Verifiers may re-confirm it whenever they like.")}
        </Text>
      )}
    </Stack>
  );
}
