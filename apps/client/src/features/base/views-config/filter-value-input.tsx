import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { useDebouncedValue } from "@mantine/hooks";
import {
  Group,
  MultiSelect,
  NumberInput,
  Select,
  SegmentedControl,
  Stack,
  TextInput,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import type {
  DateFilterValue,
  FilterOperator,
  IBaseChoice,
  IBaseProperty,
} from "@/features/base/types/base.types";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import { useWorkspaceMembersQuery } from "@/features/workspace/queries/workspace-query";
import { referenceStoreAtomFamily } from "@/features/base/atoms/base-atoms";
import type { IUser } from "@/features/user/types/user.types";
import {
  ANCHOR_LABEL_KEY,
  RANGE_DIRS,
  RANGE_DIR_LABEL_KEY,
  RANGE_UNITS,
  RANGE_UNIT_LABEL_KEY,
  RELATIVE_ANCHORS,
  asDateFilterValue,
  defaultDateValue,
  opTakesArrayValue,
  opTakesNoValue,
  type DateFilterMode,
} from "./filter-utils";

/**
 * Bases — the value widget for a single filter condition (Work Unit G).
 *
 * The widget is selected by the property's `filterInputKind` descriptor
 * (choices/number/boolean/text/person/date) — so the builder does not depend on
 * Unit F's concrete field components, only on the frozen registry contract. The
 * operator drives value *arity*: emptiness operators render nothing; set
 * operators (any/none/all) render a multi-value widget.
 */

interface FilterValueInputProps {
  property: IBaseProperty;
  op: FilterOperator;
  value: unknown;
  onChange: (value: unknown) => void;
}

export function FilterValueInput({
  property,
  op,
  value,
  onChange,
}: FilterValueInputProps) {
  if (opTakesNoValue(op)) return null;

  const kind = getFieldDescriptor(property.type).filterInputKind;
  const multiple = opTakesArrayValue(op);

  switch (kind) {
    case "choices":
      return (
        <ChoicesInput
          property={property}
          multiple={multiple}
          value={value}
          onChange={onChange}
        />
      );
    case "number":
      return <NumberValueInput value={value} onChange={onChange} />;
    case "boolean":
      return <BooleanValueInput value={value} onChange={onChange} />;
    case "person":
      return (
        <PersonValueInput
          property={property}
          multiple={multiple}
          value={value}
          onChange={onChange}
        />
      );
    case "date":
      return <DateFilterInput value={value} onChange={onChange} />;
    case "text":
    default:
      return <TextValueInput value={value} onChange={onChange} />;
  }
}

// ---------------------------------------------------------------------------
// text / number / boolean
// ---------------------------------------------------------------------------

function TextValueInput({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  return (
    <TextInput
      size="xs"
      placeholder={t("Value")}
      value={typeof value === "string" ? value : ""}
      onChange={(e) => onChange(e.currentTarget.value)}
      style={{ flex: 1, minWidth: 120 }}
    />
  );
}

function NumberValueInput({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  return (
    <NumberInput
      size="xs"
      placeholder={t("Value")}
      value={typeof value === "number" ? value : ""}
      onChange={(v) => onChange(v === "" || v == null ? undefined : Number(v))}
      style={{ flex: 1, minWidth: 120 }}
    />
  );
}

function BooleanValueInput({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      size="xs"
      value={value === true ? "true" : value === false ? "false" : null}
      onChange={(v) => onChange(v === null ? undefined : v === "true")}
      data={[
        { value: "true", label: t("Checked") },
        { value: "false", label: t("Unchecked") },
      ]}
      style={{ flex: 1, minWidth: 120 }}
    />
  );
}

// ---------------------------------------------------------------------------
// choices (select / status / multiSelect)
// ---------------------------------------------------------------------------

function ChoicesInput({
  property,
  multiple,
  value,
  onChange,
}: {
  property: IBaseProperty;
  multiple: boolean;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  const choices: IBaseChoice[] = property.typeOptions?.choices ?? [];
  const order = property.typeOptions?.choiceOrder;
  const data = useMemo(() => {
    const byId = new Map(choices.map((c) => [c.id, c]));
    const ordered = order
      ? order.map((id) => byId.get(id)).filter(Boolean as unknown as (c: IBaseChoice | undefined) => c is IBaseChoice)
      : choices;
    return ordered.map((c) => ({ value: c.id, label: c.name }));
  }, [choices, order]);

  if (multiple) {
    return (
      <MultiSelect
        size="xs"
        searchable
        placeholder={t("Select…")}
        data={data}
        value={Array.isArray(value) ? (value as string[]) : []}
        onChange={(v) => onChange(v)}
        style={{ flex: 1, minWidth: 160 }}
      />
    );
  }
  return (
    <Select
      size="xs"
      searchable
      placeholder={t("Select…")}
      data={data}
      value={typeof value === "string" ? value : null}
      onChange={(v) => onChange(v ?? undefined)}
      style={{ flex: 1, minWidth: 160 }}
    />
  );
}

// ---------------------------------------------------------------------------
// person (workspace-user search)
// ---------------------------------------------------------------------------

function PersonValueInput({
  property,
  multiple,
  value,
  onChange,
}: {
  property: IBaseProperty;
  multiple: boolean;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 300);
  const { data: members } = useWorkspaceMembersQuery({
    query: debounced,
    limit: 25,
  });
  const refStore = useAtomValue(referenceStoreAtomFamily(property.pageId));

  // Accumulate discovered {id -> label} so previously-selected users keep a
  // label even when they fall out of the current search page.
  const [options, setOptions] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    const items = (members?.items ?? []) as IUser[];
    if (items.length === 0) return;
    setOptions((prev) => {
      const next = new Map(prev);
      for (const u of items) next.set(u.id, u.name);
      return next;
    });
  }, [members]);

  const selectedIds = multiple
    ? Array.isArray(value)
      ? (value as string[])
      : []
    : typeof value === "string"
      ? [value]
      : [];

  const data = useMemo(() => {
    const map = new Map<string, string>();
    for (const [id, name] of options) map.set(id, name);
    // Ensure selected ids always resolve to a label.
    for (const id of selectedIds) {
      if (!map.has(id)) map.set(id, refStore.users[id]?.name ?? id);
    }
    return Array.from(map, ([value, label]) => ({ value, label }));
  }, [options, selectedIds, refStore]);

  if (multiple) {
    return (
      <MultiSelect
        size="xs"
        searchable
        placeholder={t("Select people…")}
        data={data}
        value={selectedIds}
        onChange={(v) => onChange(v)}
        onSearchChange={setSearch}
        searchValue={search}
        style={{ flex: 1, minWidth: 180 }}
      />
    );
  }
  return (
    <Select
      size="xs"
      searchable
      placeholder={t("Select a person…")}
      data={data}
      value={typeof value === "string" ? value : null}
      onChange={(v) => onChange(v ?? undefined)}
      onSearchChange={setSearch}
      searchValue={search}
      style={{ flex: 1, minWidth: 180 }}
    />
  );
}

// ---------------------------------------------------------------------------
// date (DateFilterValue: exact | relative | range)
// ---------------------------------------------------------------------------

function DateFilterInput({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  const dv = asDateFilterValue(value);
  const mode: DateFilterMode = dv?.mode ?? "exact";

  const setMode = (m: DateFilterMode) => {
    if (m === mode) return;
    onChange(defaultDateValue(m));
  };

  return (
    <Stack gap={6} style={{ flex: 1, minWidth: 200 }}>
      <SegmentedControl
        size="xs"
        value={mode}
        onChange={(m) => setMode(m as DateFilterMode)}
        data={[
          { value: "exact", label: t("Exact") },
          { value: "relative", label: t("Relative") },
          { value: "range", label: t("Range") },
        ]}
      />
      {mode === "exact" && (
        <DatePickerInput
          size="xs"
          placeholder={t("Choose a date")}
          value={dv?.mode === "exact" ? dv.date : null}
          onChange={(d) =>
            onChange(
              d
                ? ({ mode: "exact", date: d } satisfies DateFilterValue)
                : undefined,
            )
          }
          popoverProps={{ withinPortal: true }}
        />
      )}
      {mode === "relative" && (
        <Select
          size="xs"
          value={dv?.mode === "relative" ? dv.anchor : "today"}
          onChange={(a) =>
            a &&
            onChange({
              mode: "relative",
              anchor: a,
            } as DateFilterValue)
          }
          data={RELATIVE_ANCHORS.map((a) => ({
            value: a,
            label: t(ANCHOR_LABEL_KEY[a]),
          }))}
        />
      )}
      {mode === "range" && (
        <Group gap={6} wrap="nowrap">
          <Select
            size="xs"
            value={dv?.mode === "range" ? dv.dir : "this"}
            onChange={(dir) =>
              dir &&
              onChange({
                mode: "range",
                dir,
                unit: dv?.mode === "range" ? dv.unit : "week",
              } as DateFilterValue)
            }
            data={RANGE_DIRS.map((d) => ({
              value: d,
              label: t(RANGE_DIR_LABEL_KEY[d]),
            }))}
            style={{ flex: 1 }}
          />
          <Select
            size="xs"
            value={dv?.mode === "range" ? dv.unit : "week"}
            onChange={(unit) =>
              unit &&
              onChange({
                mode: "range",
                dir: dv?.mode === "range" ? dv.dir : "this",
                unit,
              } as DateFilterValue)
            }
            data={RANGE_UNITS.map((u) => ({
              value: u,
              label: t(RANGE_UNIT_LABEL_KEY[u]),
            }))}
            style={{ flex: 1 }}
          />
        </Group>
      )}
    </Stack>
  );
}
