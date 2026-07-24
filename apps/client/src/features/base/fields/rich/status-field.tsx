/**
 * `status` field descriptor (Unit F2). Single choice like `select`, but choices
 * carry a lane `category` (todo/inProgress/complete). Seeded with default status
 * choices so a fresh status column is immediately usable / kanban-groupable.
 */

import React from "react";
import { IconCircleDot } from "@tabler/icons-react";
import type {
  FieldConfigUIProps,
  FieldDescriptor,
} from "@/features/base/registry/field-registry";
import type {
  IBaseChoice,
  IBaseTypeOptions,
} from "@/features/base/types/base.types";
import { ChoiceEditor } from "./shared/choice-editor";
import {
  makeChoiceEditor,
  makeChoiceRenderer,
  makeChoiceRowDetail,
} from "./shared/choice-cells";

/** Default status choices (stable ids), one per category. */
function defaultStatusChoices(): IBaseChoice[] {
  return [
    { id: "todo", name: "To do", color: "gray", category: "todo" },
    { id: "inprogress", name: "In progress", color: "blue", category: "inProgress" },
    { id: "done", name: "Done", color: "green", category: "complete" },
  ];
}

function StatusConfigUI({ typeOptions, onChange }: FieldConfigUIProps) {
  return <ChoiceEditor typeOptions={typeOptions} onChange={onChange} withCategory />;
}

export const statusField: FieldDescriptor = {
  type: "status",
  icon: IconCircleDot,
  label: "Status",
  CellRenderer: makeChoiceRenderer(false),
  CellEditor: makeChoiceEditor(false),
  RowDetailField: makeChoiceRowDetail(false),
  ConfigUI: StatusConfigUI,
  defaultTypeOptions: (): IBaseTypeOptions => {
    const choices = defaultStatusChoices();
    return { choices, choiceOrder: choices.map((c) => c.id) };
  },
  filterInputKind: "choices",
  isSystem: false,
  supportedOperators: ["eq", "neq", "isEmpty", "isNotEmpty"],
};
