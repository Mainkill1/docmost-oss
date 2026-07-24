/**
 * `multiSelect` field descriptor (Unit F2). Value is an ARRAY of choice ids;
 * renders a row of chips. Shares the choice editor + choice cells with select.
 */

import React from "react";
import { IconListCheck } from "@tabler/icons-react";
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

function MultiSelectConfigUI({ typeOptions, onChange }: FieldConfigUIProps) {
  return <ChoiceEditor typeOptions={typeOptions} onChange={onChange} />;
}

export const multiSelectField: FieldDescriptor = {
  type: "multiSelect",
  icon: IconListCheck,
  label: "Multi-select",
  CellRenderer: makeChoiceRenderer(true),
  CellEditor: makeChoiceEditor(true),
  RowDetailField: makeChoiceRowDetail(true),
  ConfigUI: MultiSelectConfigUI,
  defaultTypeOptions: (): IBaseTypeOptions => ({ choices: [], choiceOrder: [] }),
  filterInputKind: "choices",
  isSystem: false,
  supportedOperators: ["any", "none", "all", "isEmpty", "isNotEmpty"],
};
