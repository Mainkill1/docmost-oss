import { useAtomValue } from "jotai";
import { currentUserAtom } from "@/features/user/atoms/current-user-atom.ts";
import { UserRole } from "@/lib/types.ts";
import { ITemplate } from "@/features/template/types/template.types.ts";

export interface ITemplatePermissions {
  /** May the user open the "New template" flow at all? */
  canCreate: boolean;
  /** May the user author/assign the Global scope (admins only)? */
  canUseGlobalScope: boolean;
  /**
   * May the user manage (edit/delete) an already-existing template from the
   * gallery? Per §5 the gallery overflow menu is admin-only; space-scoped
   * member management is enforced server-side and surfaced in the editor.
   */
  canManage: (template?: Pick<ITemplate, "spaceId">) => boolean;
  isAdmin: boolean;
}

/**
 * Derives the client-side template gating from the current user's workspace
 * role and the `templates.allowMemberTemplates` flag (§5).
 *
 * Note on the *licensed* "Templates feature" flag: this OSS fork ships
 * templates un-gated, so there is no plan/license capability to AND in — the
 * feature is always available and this hook's role/flag gating is the whole
 * story. `canCreate`, `canUseGlobalScope`, and `canManage` remain governed by
 * the user's workspace role and the `templates.allowMemberTemplates` flag.
 */
export function useTemplatePermissions(): ITemplatePermissions {
  const currentUser = useAtomValue(currentUserAtom);
  const role = currentUser?.user?.role;
  const isAdmin = role === UserRole.ADMIN || role === UserRole.OWNER;
  const allowMemberTemplates =
    currentUser?.workspace?.settings?.templates?.allowMemberTemplates ??
    currentUser?.workspace?.allowMemberTemplates ??
    false;

  const canCreate = isAdmin || allowMemberTemplates;

  return {
    isAdmin,
    canCreate,
    canUseGlobalScope: isAdmin,
    canManage: (template) => {
      if (isAdmin) return true;
      // Members may manage only space-scoped templates, and only where they
      // hold manage-page rights — the space-level check is authoritative on
      // the server, so the gallery keeps the menu admin-only and the editor
      // relies on server 403s for member edge cases.
      if (!allowMemberTemplates) return false;
      return !!template?.spaceId;
    },
  };
}
