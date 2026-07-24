import { Group, Text } from "@mantine/core";
import { IconUserEdit } from "@tabler/icons-react";
import { useAtomValue } from "jotai";
import type { ComponentType } from "react";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { referenceStoreAtomFamily } from "@/features/base/atoms/base-atoms";
import type {
  CellEditorProps,
  CellRendererProps,
  FieldDescriptor,
  RowDetailFieldProps,
} from "@/features/base/registry/field-registry";
import type { BaseCellValue, IBaseRow } from "@/features/base/types/base.types";
import { cellToId, PERSON_OPERATORS } from "./shared";

const accessor = (row: IBaseRow): BaseCellValue =>
  row.lastUpdatedById ?? row.creatorId ?? null;

/**
 * Resolve a user id to {name, avatarUrl} through the per-base reference store
 * (jotai atomFamily keyed by the row's base pageId). The frozen component props
 * carry no `references` bag, so the reference store — which `useBaseRows` fills
 * from each row-list response's `references` side-table — is the resolution path.
 */
function usePersonChip(row: IBaseRow, value: BaseCellValue) {
  const store = useAtomValue(referenceStoreAtomFamily(row.pageId));
  const id = cellToId(value != null ? value : accessor(row));
  if (!id) return null;
  const user = store.users[id];
  return { id, name: user?.name ?? id, avatarUrl: user?.avatarUrl ?? undefined };
}

const Cell: ComponentType<CellRendererProps> = ({ value, row, dense }) => {
  const chip = usePersonChip(row, value);
  if (!chip) return null;
  return (
    <Group gap={6} wrap="nowrap">
      <CustomAvatar name={chip.name} avatarUrl={chip.avatarUrl} size={dense ? 18 : 22} />
      <Text size="sm" c="dimmed" lineClamp={1}>
        {chip.name}
      </Text>
    </Group>
  );
};

// Read-only: the "editor" reuses the display; last-edited-by is server-derived.
const Editor: ComponentType<CellEditorProps> = ({ value, row }) => {
  const chip = usePersonChip(row, value);
  if (!chip) return null;
  return (
    <Group gap={6} wrap="nowrap" px={8}>
      <CustomAvatar name={chip.name} avatarUrl={chip.avatarUrl} size={18} />
      <Text size="sm" c="dimmed" lineClamp={1}>
        {chip.name}
      </Text>
    </Group>
  );
};

const RowDetail: ComponentType<RowDetailFieldProps> = ({ value, property, row }) => {
  const chip = usePersonChip(row, value);
  return (
    <div>
      <Text size="sm" fw={500} mb={4}>
        {property.name}
      </Text>
      {chip ? (
        <Group gap={6} wrap="nowrap">
          <CustomAvatar name={chip.name} avatarUrl={chip.avatarUrl} size={22} />
          <Text size="sm">{chip.name}</Text>
        </Group>
      ) : (
        <Text size="sm" c="dimmed">
          —
        </Text>
      )}
    </div>
  );
};

export const lastEditedByFieldDescriptor: FieldDescriptor = {
  type: "lastEditedBy",
  icon: IconUserEdit,
  label: "Last edited by",
  CellRenderer: Cell,
  CellEditor: Editor,
  RowDetailField: RowDetail,
  filterInputKind: "person",
  isSystem: true,
  systemAccessor: accessor,
  supportedOperators: PERSON_OPERATORS,
};
