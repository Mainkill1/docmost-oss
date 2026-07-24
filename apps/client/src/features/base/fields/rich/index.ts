/**
 * Rich / reference field types (Unit F2).
 *
 * Registers the select / status / multiSelect / date / person / page / file /
 * formula field descriptors into the frozen field registry. Call
 * `registerRichFields()` once during app/base bootstrap — this module does NOT
 * self-invoke on import (so it stays tree-shake- and test-friendly).
 */

import { registerField } from "@/features/base/registry/field-registry";
import { selectField } from "./select-field";
import { statusField } from "./status-field";
import { multiSelectField } from "./multi-select-field";
import { dateField } from "./date-field";
import { personField } from "./person-field";
import { pageField } from "./page-field";
import { fileField } from "./file-field";
import { formulaField } from "./formula-field";

/** Register every rich/reference field descriptor. Idempotent. */
export function registerRichFields(): void {
  registerField(selectField);
  registerField(statusField);
  registerField(multiSelectField);
  registerField(dateField);
  registerField(personField);
  registerField(pageField);
  registerField(fileField);
  registerField(formulaField);
}

// Named re-exports (for tests / direct consumers).
export {
  selectField,
  statusField,
  multiSelectField,
  dateField,
  personField,
  pageField,
  fileField,
  formulaField,
};

// Shared modules re-exported so Unit G (filter builder) can mount the date-filter
// input, and other units can reuse the choice editor.
export { DateFilterInput } from "./shared/date-filter-input";
export { ChoiceEditor } from "./shared/choice-editor";
export { ChoiceChip } from "./shared/choice-chip";
