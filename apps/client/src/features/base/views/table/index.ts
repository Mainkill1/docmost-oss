import { registerView } from "@/features/base/registry/view-registry";
import { TableView } from "./table-view";

/**
 * Register the table/grid view renderer with the frozen view-registry.
 *
 * NOT self-invoked at import time — the base-feature orchestrator (barrel) calls
 * this so registration order is explicit and views can land independently.
 */
export function registerTableView(): void {
  registerView({ type: "table", ViewComponent: TableView });
}

export { TableView } from "./table-view";
