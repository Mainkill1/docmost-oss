import { registerAllFields } from "@/features/base/fields/register-fields";
import { registerAllViews } from "@/features/base/views/register-views";

let registered = false;

/**
 * Idempotently register all field descriptors and view renderers into their
 * frozen registries. The base-page module calls this at load time so the shell
 * can resolve real renderers on first paint. Safe to call repeatedly.
 */
export function ensureBaseRegistered(): void {
  if (registered) return;
  registered = true;
  registerAllFields();
  registerAllViews();
}
