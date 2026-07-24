import { registerValueFields } from "@/features/base/fields/value";
import { registerRichFields } from "@/features/base/fields/rich";

/**
 * Populate the field-type registry (Unit F1 value/system types + F2 rich/
 * reference types). Called once by the base bootstrap before the shell renders.
 */
export function registerAllFields(): void {
  registerValueFields();
  registerRichFields();
}
