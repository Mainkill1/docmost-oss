import { registerView } from "@/features/base/registry/view-registry";
import { KanbanView } from "./kanban-view";
import { KanbanGroupByPicker } from "./kanban-group-by-picker";

export { KanbanView } from "./kanban-view";
export { KanbanGroupByPicker } from "./kanban-group-by-picker";

/**
 * Register the kanban renderer (Unit E) into the frozen view registry.
 *
 * Deliberately NOT self-invoked at import: the base-page shell (or a units
 * bootstrap module) calls this once so registration order stays explicit and
 * tree-shaking of unused views remains possible.
 */
export function registerKanbanView(): void {
  registerView({
    type: "kanban",
    ViewComponent: KanbanView,
    ToolbarExtras: KanbanGroupByPicker,
  });
}
