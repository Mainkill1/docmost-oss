/**
 * Bases — peripheral integration surface (Work Unit J).
 *
 * Client-only wiring that plugs the (server-implemented) base endpoints into
 * the surrounding app: CSV export, page->base conversion, top-level base
 * creation with starter templates, and the `/base/:pageId` navigation helper.
 * Everything here is additive and reuses `base-api` + the frozen contract.
 */
export { buildBaseUrl } from "./base-nav";
export {
  useExportBaseCsvMutation,
  useConvertToBaseMutation,
  useCreateBaseInSpaceMutation,
} from "./use-base-peripheral";
export { BaseCsvExportButton } from "./base-csv-export-button";
export { ConvertToBaseMenuItem } from "./convert-to-base-menu-item";
export { NewBaseMenu, NewBaseSidebarButton } from "./new-base-menu";
