import {
  IPagePermissionRoleOption,
  PageAccessRole,
} from "@/features/page-permission/types/page-permission.types.ts";

/**
 * Role metadata for the page-permission dropdowns. Labels/descriptions are
 * English source strings and are passed through `t()` at render time (matching
 * how the space-role data is handled elsewhere in the client).
 */
export const pagePermissionRoleOptions: IPagePermissionRoleOption[] = [
  {
    label: "Editor",
    value: "writer",
    description: "May change this page and decide who else can reach it",
  },
  {
    label: "Viewer",
    value: "reader",
    description: "May read this page but cannot change it",
  },
];

/** New members are granted edit by default, per spec. */
export const DEFAULT_PAGE_ROLE: PageAccessRole = "writer";

// TODO(cleanroom): synthesis calls for wiki-tuned levels beyond view/edit —
// a first-class `comment-only` role and a grantable `verify` capability. The
// server contract only exposes "reader"/"writer", so these are deferred until
// the API and access model add them; adding them here would be half a feature.

export function getPageRoleOption(
  value: string,
): IPagePermissionRoleOption | undefined {
  return pagePermissionRoleOptions.find((option) => option.value === value);
}

export function getPageRoleLabel(value: string): string {
  return getPageRoleOption(value)?.label ?? value;
}
