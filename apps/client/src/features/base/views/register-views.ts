import { registerTableView } from "@/features/base/views/table";
import { registerKanbanView } from "@/features/base/views/kanban";

/**
 * Populate the view-renderer registry (Unit D table + Unit E kanban). Called
 * once by the base bootstrap before the shell renders.
 */
export function registerAllViews(): void {
  registerTableView();
  registerKanbanView();
}
