/**
 * `person` field descriptor (Unit F2). Cell stores workspace user id(s) — a bare
 * id string (single) or an array (when `allowMultiple`). Rendered as avatar+name
 * resolved through the base reference store. The picker reuses the existing
 * search-suggestions query (`includeUsers`), the same source the member pickers
 * elsewhere use.
 */

import React, { useMemo, useState } from "react";
import {
  Combobox,
  Group,
  Input,
  InputBase,
  Pill,
  ScrollArea,
  Switch,
  Text,
  useCombobox,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconCheck, IconUser } from "@tabler/icons-react";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { useSearchSuggestionsQuery } from "@/features/search/queries/search-query";
import type { IUser } from "@/features/user/types/user.types";
import { mergeReferencesAtom } from "@/features/base/atoms/base-atoms";
import type {
  BaseCellValue,
  IBaseTypeOptions,
} from "@/features/base/types/base.types";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldConfigUIProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { asIdArray } from "./shared/util";
import { resolveUser, useReferenceStore } from "./shared/use-references";

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

function PersonCellRenderer({ value, property, dense }: CellRendererProps) {
  const store = useReferenceStore(property.pageId);
  const ids = asIdArray(value);
  if (ids.length === 0) return null;
  return (
    <Group gap={dense ? 4 : 6} wrap={dense ? "nowrap" : "wrap"} style={{ overflow: "hidden" }}>
      {ids.map((id) => {
        const u = resolveUser(store, id);
        return (
          <Group key={id} gap={4} wrap="nowrap">
            <CustomAvatar avatarUrl={u.avatarUrl ?? undefined} name={u.name} size={dense ? 18 : 22} />
            <Text size="sm" lineClamp={1}>
              {u.name}
            </Text>
          </Group>
        );
      })}
    </Group>
  );
}

// ---------------------------------------------------------------------------
// Picker
// ---------------------------------------------------------------------------

function PersonPicker({
  value,
  property,
  allowMultiple,
  autoFocus,
  onChange,
  onCommit,
  onCancel,
}: {
  value: BaseCellValue;
  property: { pageId: string };
  allowMultiple: boolean;
  autoFocus?: boolean;
  onChange: (v: BaseCellValue) => void;
  onCommit?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const store = useReferenceStore(property.pageId);
  const mergeReferences = useSetAtom(mergeReferencesAtom);
  const combobox = useCombobox({ onDropdownClose: () => onCommit?.() });

  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 300);
  const { data: suggestion } = useSearchSuggestionsQuery({
    query: debounced,
    includeUsers: true,
  });

  const users = useMemo<IUser[]>(
    () => (suggestion?.users?.filter(Boolean) as IUser[]) ?? [],
    [suggestion],
  );

  const selectedIds = asIdArray(value);
  const selectedSet = new Set(selectedIds);

  const pick = (user: IUser) => {
    // Bridge: seed the reference store so the freshly-picked user renders before
    // the next row refetch ships an updated `references` side-table.
    mergeReferences({
      pageId: property.pageId,
      references: {
        users: { [user.id]: { name: user.name, avatarUrl: user.avatarUrl } },
      },
    });
    if (allowMultiple) {
      const next = selectedSet.has(user.id)
        ? selectedIds.filter((x) => x !== user.id)
        : [...selectedIds, user.id];
      onChange(next);
    } else {
      onChange(selectedSet.has(user.id) ? null : user.id);
      combobox.closeDropdown();
    }
    setSearch("");
  };

  const remove = (id: string) => {
    if (allowMultiple) onChange(selectedIds.filter((x) => x !== id));
    else onChange(null);
  };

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
      {selectedIds.length > 0 ? (
        <Group gap={4} wrap="wrap">
          {selectedIds.map((id) => {
            const u = resolveUser(store, id);
            return (
              <Pill
                key={id}
                withRemoveButton
                onRemove={() => remove(id)}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <Group gap={4} wrap="nowrap" component="span">
                  <CustomAvatar avatarUrl={u.avatarUrl ?? undefined} name={u.name} size={16} />
                  {u.name}
                </Group>
              </Pill>
            );
          })}
        </Group>
      ) : (
        <Input.Placeholder>{t("Select a person")}</Input.Placeholder>
      )}
    </InputBase>
  );

  return (
    <Combobox store={combobox} withinPortal onOptionSubmit={(id) => {
      const u = users.find((x) => x.id === id);
      if (u) pick(u);
    }}>
      <Combobox.Target>{target}</Combobox.Target>
      <Combobox.Dropdown>
        <Combobox.Search
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          placeholder={t("Search for users")}
        />
        <Combobox.Options>
          <ScrollArea.Autosize mah={240} type="scroll">
            {users.length === 0 && <Combobox.Empty>{t("No users")}</Combobox.Empty>}
            {users.map((u) => (
              <Combobox.Option value={u.id} key={u.id} active={selectedSet.has(u.id)}>
                <Group gap="xs" wrap="nowrap">
                  {selectedSet.has(u.id) ? <IconCheck size={14} /> : <span style={{ width: 14 }} />}
                  <CustomAvatar avatarUrl={u.avatarUrl} name={u.name} size={22} />
                  <div>
                    <Text size="sm" lineClamp={1}>{u.name}</Text>
                    {u.email && (
                      <Text size="xs" c="dimmed" lineClamp={1}>{u.email}</Text>
                    )}
                  </div>
                </Group>
              </Combobox.Option>
            ))}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}

function allowMultipleOf(typeOptions: IBaseTypeOptions | null | undefined): boolean {
  return !!typeOptions?.allowMultiple;
}

function PersonCellEditor(props: CellEditorProps) {
  return (
    <PersonPicker
      value={props.value}
      property={props.property}
      allowMultiple={allowMultipleOf(props.property.typeOptions)}
      autoFocus={props.autoFocus}
      onChange={props.onChange}
      onCommit={props.onCommit}
      onCancel={props.onCancel}
    />
  );
}

function PersonRowDetailField(props: RowDetailFieldProps) {
  if (props.readOnly) {
    return <PersonCellRenderer value={props.value} property={props.property} row={props.row} />;
  }
  return (
    <PersonPicker
      value={props.value}
      property={props.property}
      allowMultiple={allowMultipleOf(props.property.typeOptions)}
      onChange={props.onChange}
    />
  );
}

function PersonConfigUI({ typeOptions, onChange }: FieldConfigUIProps) {
  const { t } = useTranslation();
  return (
    <Switch
      label={t("Allow multiple people")}
      checked={!!typeOptions.allowMultiple}
      onChange={(e) =>
        onChange({ ...typeOptions, allowMultiple: e.currentTarget.checked })
      }
    />
  );
}

export const personField: FieldDescriptor = {
  type: "person",
  icon: IconUser,
  label: "Person",
  CellRenderer: PersonCellRenderer,
  CellEditor: PersonCellEditor,
  RowDetailField: PersonRowDetailField,
  ConfigUI: PersonConfigUI,
  defaultTypeOptions: (): IBaseTypeOptions => ({ allowMultiple: false }),
  filterInputKind: "person",
  isSystem: false,
  supportedOperators: ["any", "none", "isEmpty", "isNotEmpty"],
};
