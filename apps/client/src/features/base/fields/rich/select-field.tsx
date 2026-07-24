/**
 * `select` field descriptor (Unit F2). Single colored choice.
 */

import React from "react";
import { IconSelect } from "@tabler/icons-react";
import type {
  FieldConfigUIProps,
  FieldDescriptor,
} from "@/features/base/registry/field-registry";
import type { IBaseTypeOptions } from "@/features/base/types/base.types";
import { ChoiceEditor } from "./shared/choice-editor";
import {
  makeChoiceEditor,
  makeChoiceRenderer,
  makeChoiceRowDetail,
} from "./shared/choice-cells";

function SelectConfigUI({ typeOptions, onChange }: FieldConfigUIProps) {
  return <ChoiceEditor typeOptions={typeOptions} onChange={onChange} />;
}

export const selectField: FieldDescriptor = {
  type: "select",
  icon: IconSelect,
  label: "Select",
  CellRenderer: makeChoiceRenderer(false),
  CellEditor: makeChoiceEditor(false),
  RowDetailField: makeChoiceRowDetail(false),
  ConfigUI: SelectConfigUI,
  defaultTypeOptions: (): IBaseTypeOptions => ({ choices: [], choiceOrder: [] }),
  filterInputKind: "choices",
  isSystem: false,
  supportedOperators: ["eq", "neq", "isEmpty", "isNotEmpty"],
};
