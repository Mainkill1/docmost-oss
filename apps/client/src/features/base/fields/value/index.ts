import { registerField } from "@/features/base/registry/field-registry";
import { checkboxFieldDescriptor } from "./checkbox";
import { createdAtFieldDescriptor } from "./createdAt";
import { emailFieldDescriptor } from "./email";
import { lastEditedAtFieldDescriptor } from "./lastEditedAt";
import { lastEditedByFieldDescriptor } from "./lastEditedBy";
import { longTextFieldDescriptor } from "./longText";
import { numberFieldDescriptor } from "./number";
import { textFieldDescriptor } from "./text";
import { urlFieldDescriptor } from "./url";

/**
 * Unit F1 — the "value" field cluster: text/longText/number/checkbox/url/email
 * plus the read-only system types createdAt/lastEditedAt/lastEditedBy.
 *
 * Registers each descriptor into the central field registry. NOT self-invoked at
 * import — the orchestrator's barrel calls this so registration order across all
 * F clusters stays deterministic.
 */
export function registerValueFields(): void {
  registerField(textFieldDescriptor);
  registerField(longTextFieldDescriptor);
  registerField(numberFieldDescriptor);
  registerField(checkboxFieldDescriptor);
  registerField(urlFieldDescriptor);
  registerField(emailFieldDescriptor);
  registerField(createdAtFieldDescriptor);
  registerField(lastEditedAtFieldDescriptor);
  registerField(lastEditedByFieldDescriptor);
}

export {
  textFieldDescriptor,
  longTextFieldDescriptor,
  numberFieldDescriptor,
  checkboxFieldDescriptor,
  urlFieldDescriptor,
  emailFieldDescriptor,
  createdAtFieldDescriptor,
  lastEditedAtFieldDescriptor,
  lastEditedByFieldDescriptor,
};
