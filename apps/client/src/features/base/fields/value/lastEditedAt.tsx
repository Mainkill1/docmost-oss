import { IconCalendarClock } from "@tabler/icons-react";
import type { FieldDescriptor } from "@/features/base/registry/field-registry";
import type { IBaseRow } from "@/features/base/types/base.types";
import { DATE_OPERATORS } from "./shared";
import { makeSystemDateComponents } from "./system-date";

const accessor = (row: IBaseRow) => row.updatedAt;
const { Cell, Editor, RowDetail } = makeSystemDateComponents(accessor);

export const lastEditedAtFieldDescriptor: FieldDescriptor = {
  type: "lastEditedAt",
  icon: IconCalendarClock,
  label: "Last edited time",
  CellRenderer: Cell,
  CellEditor: Editor,
  RowDetailField: RowDetail,
  filterInputKind: "date",
  isSystem: true,
  systemAccessor: accessor,
  supportedOperators: DATE_OPERATORS,
};
