/**
 * `page` field descriptor (Unit F2). Cell stores a single wiki page id; rendered
 * as the page's icon + title via the base reference store. The picker reuses the
 * existing search-suggestions query (`includePages`). No configurable options.
 */

import React, { useMemo, useState } from "react";
import {
  Combobox,
  Group,
  Input,
  InputBase,
  ScrollArea,
  Text,
  useCombobox,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconFile } from "@tabler/icons-react";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { useSearchSuggestionsQuery } from "@/features/search/queries/search-query";
import type { IPage } from "@/features/page/types/page.types";
import { mergeReferencesAtom } from "@/features/base/atoms/base-atoms";
import type { BaseCellValue } from "@/features/base/types/base.types";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import { asId } from "./shared/util";
import { resolvePage, useReferenceStore } from "./shared/use-references";

function PageChip({ icon, title }: { icon?: string | null; title: string }) {
  return (
    <Group gap={4} wrap="nowrap" style={{ overflow: "hidden" }}>
      <span aria-hidden style={{ lineHeight: 1 }}>{icon || "\u{1F4C4}"}</span>
      <Text size="sm" lineClamp={1}>{title}</Text>
    </Group>
  );
}

function PageCellRenderer({ value, property }: CellRendererProps) {
  const store = useReferenceStore(property.pageId);
  const id = asId(value);
  if (!id) return null;
  const p = resolvePage(store, id);
  return <PageChip icon={p.icon} title={p.title || id} />;
}

function PagePicker({
  value,
  property,
  autoFocus,
  onChange,
  onCommit,
  onCancel,
}: {
  value: BaseCellValue;
  property: { pageId: string };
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
    includePages: true,
  });
  const pages = useMemo<IPage[]>(
    () => (suggestion?.pages?.filter(Boolean) as IPage[]) ?? [],
    [suggestion],
  );

  const id = asId(value);
  const current = id ? resolvePage(store, id) : null;

  const pick = (page: IPage) => {
    mergeReferences({
      pageId: property.pageId,
      references: {
        pages: {
          [page.id]: {
            id: page.id,
            title: page.title,
            slugId: page.slugId,
            icon: page.icon,
          },
        },
      },
    });
    onChange(page.id);
    combobox.closeDropdown();
    setSearch("");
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
      rightSection={
        current ? (
          <Combobox.ClearButton onClear={() => onChange(null)} />
        ) : (
          <Combobox.Chevron />
        )
      }
      rightSectionPointerEvents={current ? "all" : "none"}
    >
      {current ? (
        <PageChip icon={current.icon} title={current.title || id!} />
      ) : (
        <Input.Placeholder>{t("Link a page")}</Input.Placeholder>
      )}
    </InputBase>
  );

  return (
    <Combobox store={combobox} withinPortal onOptionSubmit={(pid) => {
      const p = pages.find((x) => x.id === pid);
      if (p) pick(p);
    }}>
      <Combobox.Target>{target}</Combobox.Target>
      <Combobox.Dropdown>
        <Combobox.Search
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          placeholder={t("Search pages")}
        />
        <Combobox.Options>
          <ScrollArea.Autosize mah={240} type="scroll">
            {pages.length === 0 && <Combobox.Empty>{t("No pages")}</Combobox.Empty>}
            {pages.map((p) => (
              <Combobox.Option value={p.id} key={p.id} active={p.id === id}>
                <PageChip icon={p.icon} title={p.title || t("Untitled")} />
              </Combobox.Option>
            ))}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}

function PageCellEditor(props: CellEditorProps) {
  return (
    <PagePicker
      value={props.value}
      property={props.property}
      autoFocus={props.autoFocus}
      onChange={props.onChange}
      onCommit={props.onCommit}
      onCancel={props.onCancel}
    />
  );
}

function PageRowDetailField(props: RowDetailFieldProps) {
  if (props.readOnly) {
    return <PageCellRenderer value={props.value} property={props.property} row={props.row} />;
  }
  return (
    <PagePicker value={props.value} property={props.property} onChange={props.onChange} />
  );
}

export const pageField: FieldDescriptor = {
  type: "page",
  icon: IconFile,
  label: "Page",
  CellRenderer: PageCellRenderer,
  CellEditor: PageCellEditor,
  RowDetailField: PageRowDetailField,
  // no ConfigUI — page has no configurable type_options.
  filterInputKind: "text",
  isSystem: false,
  supportedOperators: ["eq", "isEmpty", "isNotEmpty"],
};
