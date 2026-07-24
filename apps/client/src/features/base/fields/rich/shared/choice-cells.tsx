/**
 * Shared choice cells (Unit F2) — one implementation of CellRenderer /
 * CellEditor / RowDetailField for select, status and multiSelect.
 *
 * Single (select/status): value is a choice id string. Multi (multiSelect):
 * value is an array of choice ids. Rendering is colored chips; editing is a
 * Combobox listing colored options with checkmarks. Deleted/unknown choice ids
 * are dropped from display (defensive).
 */

import React, { useMemo, useState } from "react";
import {
  Combobox,
  Group,
  Input,
  InputBase,
  ScrollArea,
  useCombobox,
} from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type {
  BaseCellValue,
  IBaseChoice,
} from "@/features/base/types/base.types";
import type {
  CellEditorProps,
  CellRendererProps,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { ChoiceChip } from "./choice-chip";
import { asId, asIdArray, findChoice, orderedChoices } from "./util";

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

function selectedChoices(
  props: { value: BaseCellValue; typeOptions: any },
  multi: boolean,
): IBaseChoice[] {
  const to = props.typeOptions ?? {};
  const all: IBaseChoice[] = to.choices ?? [];
  if (multi) {
    return asIdArray(props.value)
      .map((id) => findChoice(all, id))
      .filter((c): c is IBaseChoice => !!c);
  }
  const c = findChoice(all, asId(props.value));
  return c ? [c] : [];
}

export function makeChoiceRenderer(multi: boolean) {
  return function ChoiceCellRenderer({
    value,
    property,
    dense,
  }: CellRendererProps) {
    const to = property.typeOptions ?? {};
    const chosen = selectedChoices({ value, typeOptions: to }, multi);
    if (chosen.length === 0) return null;
    return (
      <Group gap={4} wrap={dense ? "nowrap" : "wrap"} style={{ overflow: "hidden" }}>
        {chosen.map((c) => (
          <ChoiceChip
            key={c.id}
            choice={c}
            disableColors={!!to.disableColors}
            dense={dense}
            maxWidth={dense ? 120 : undefined}
          />
        ))}
      </Group>
    );
  };
}

// ---------------------------------------------------------------------------
// Editor (Combobox: single or multi)
// ---------------------------------------------------------------------------

interface ChoicePickerProps {
  value: BaseCellValue;
  typeOptions: any;
  multi: boolean;
  autoFocus?: boolean;
  onChange: (value: BaseCellValue) => void;
  onCommit?: () => void;
  onCancel?: () => void;
}

function ChoicePicker({
  value,
  typeOptions,
  multi,
  autoFocus,
  onChange,
  onCommit,
  onCancel,
}: ChoicePickerProps) {
  const { t } = useTranslation();
  const combobox = useCombobox({
    onDropdownClose: () => onCommit?.(),
  });

  const to = typeOptions ?? {};
  const disableColors = !!to.disableColors;
  const options = useMemo(
    () => orderedChoices(to.choices, to.choiceOrder),
    [to.choices, to.choiceOrder],
  );

  const selectedIds = multi ? asIdArray(value) : [asId(value)].filter(Boolean) as string[];
  const selectedSet = new Set(selectedIds);

  const [search, setSearch] = useState("");
  const filtered = options.filter((o) =>
    o.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const handleSelect = (id: string) => {
    if (multi) {
      const next = selectedSet.has(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id];
      onChange(next);
      // keep dropdown open for multi
    } else {
      onChange(selectedSet.has(id) ? null : id);
      combobox.closeDropdown();
    }
    setSearch("");
  };

  const selectedChips = selectedIds
    .map((id) => findChoice(to.choices, id))
    .filter((c): c is IBaseChoice => !!c);

  const target = (
    <InputBase
      component="button"
      type="button"
      pointer
      autoFocus={autoFocus}
      onClick={() => combobox.toggleDropdown()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel?.();
      }}
      rightSection={<Combobox.Chevron />}
      rightSectionPointerEvents="none"
      multiline
      styles={{ input: { minHeight: 34 } }}
    >
      {selectedChips.length > 0 ? (
        <Group gap={4} wrap="wrap">
          {selectedChips.map((c) => (
            <ChoiceChip
              key={c.id}
              choice={c}
              disableColors={disableColors}
              dense
              onRemove={
                multi
                  ? () => onChange(selectedIds.filter((x) => x !== c.id))
                  : () => onChange(null)
              }
            />
          ))}
        </Group>
      ) : (
        <Input.Placeholder>{t("Select an option")}</Input.Placeholder>
      )}
    </InputBase>
  );

  return (
    <Combobox store={combobox} withinPortal onOptionSubmit={handleSelect}>
      <Combobox.Target>{target}</Combobox.Target>
      <Combobox.Dropdown>
        <Combobox.Search
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          placeholder={t("Search options")}
        />
        <Combobox.Options>
          <ScrollArea.Autosize mah={220} type="scroll">
            {filtered.length === 0 && (
              <Combobox.Empty>{t("No options")}</Combobox.Empty>
            )}
            {filtered.map((c) => (
              <Combobox.Option value={c.id} key={c.id} active={selectedSet.has(c.id)}>
                <Group gap="xs" wrap="nowrap">
                  {selectedSet.has(c.id) ? <IconCheck size={14} /> : <span style={{ width: 14 }} />}
                  <ChoiceChip choice={c} disableColors={disableColors} dense />
                </Group>
              </Combobox.Option>
            ))}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}

export function makeChoiceEditor(multi: boolean) {
  return function ChoiceCellEditor(props: CellEditorProps) {
    return (
      <ChoicePicker
        value={props.value}
        typeOptions={props.property.typeOptions}
        multi={multi}
        autoFocus={props.autoFocus}
        onChange={props.onChange}
        onCommit={props.onCommit}
        onCancel={props.onCancel}
      />
    );
  };
}

export function makeChoiceRowDetail(multi: boolean) {
  return function ChoiceRowDetailField(props: RowDetailFieldProps) {
    if (props.readOnly) {
      const Renderer = makeChoiceRenderer(multi);
      return (
        <Renderer value={props.value} property={props.property} row={props.row} />
      );
    }
    return (
      <ChoicePicker
        value={props.value}
        typeOptions={props.property.typeOptions}
        multi={multi}
        onChange={props.onChange}
      />
    );
  };
}
