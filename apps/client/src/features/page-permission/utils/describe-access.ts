import { TFunction } from "i18next";
import { IPageRestrictionInfo } from "@/features/page-permission/types/page-permission.types.ts";

/**
 * Legible "effective permissions" resolver (differentiation, feature 8).
 *
 * Rather than only rendering controls, we translate the resolved access facts
 * into two plain-language lines — the *state* of the page and *why* the current
 * viewer has the access they have — so the layered inheritance model is
 * self-explanatory instead of opaque.
 */

export function describeAccessState(
  info: IPageRestrictionInfo,
  t: TFunction,
  ancestorTitle?: string,
): string {
  const ancestor = ancestorTitle?.trim() || t("a page further up the tree");

  if (info.hasDirectRestriction && info.hasInheritedRestriction) {
    return t(
      "Locked here and also carried down from {{ancestor}} — a person must be cleared at every level to get in.",
      { ancestor },
    );
  }
  if (info.hasDirectRestriction) {
    return t(
      "Locked — reachable only by the people and groups shown below.",
    );
  }
  if (info.hasInheritedRestriction) {
    return t(
      "Locked by {{ancestor}} — only those cleared there may reach this page.",
      { ancestor },
    );
  }
  return t(
    "Unlocked — anyone in the space may reach this page, based on the role they hold there.",
  );
}

export function describeViewerAccess(
  info: IPageRestrictionInfo,
  t: TFunction,
): string {
  const { canManage, canEdit, canView } = info.userAccess;

  if (canManage) {
    return t("You may change this page and decide who else can reach it.");
  }
  if (canEdit) {
    return t("You may change this page.");
  }
  if (canView) {
    return t("You may read this page.");
  }
  return t("You have no access to this page right now.");
}
