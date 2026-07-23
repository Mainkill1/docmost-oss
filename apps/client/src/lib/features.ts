import { useTranslation } from "react-i18next";

/**
 * Feature flags for the self-hosted OSS build.
 *
 * The string values are the wire contract shared with the backend and must not
 * change. Whether a given feature is *available* in this build is decided
 * statically below — there is no entitlement server for the self-hosted plane.
 */
export const Feature = {
  SSO_CUSTOM: "sso:custom",
  SSO_GOOGLE: "sso:google",
  MFA: "mfa",
  API_KEYS: "api:keys",
  COMMENT_RESOLUTION: "comment:resolution",
  PAGE_PERMISSIONS: "page:permissions",
  AI: "ai",
  CONFLUENCE_IMPORT: "import:confluence",
  DOCX_IMPORT: "import:docx",
  PDF_IMPORT: "import:pdf",
  ATTACHMENT_INDEXING: "attachment:indexing",
  SECURITY_SETTINGS: "security:settings",
  MCP: "mcp",
  SCIM: "scim",
  PAGE_VERIFICATION: "page:verification",
  AUDIT_LOGS: "audit:logs",
  RETENTION: "retention",
  SHARING_CONTROLS: "sharing:controls",
  TEMPLATES: "templates",
  VIEWER_COMMENTS: "comment:viewer",
  PERSONAL_SPACES: "spaces:personal",
  DOCX_EXPORT: "export:docx",
  BASES: "bases",
} as const;

export type FeatureValue = (typeof Feature)[keyof typeof Feature];

/**
 * Features whose implementation is not part of this build. Their modules are
 * stripped, so the capability is permanently off. Everything else ships.
 */
const STRIPPED_FEATURES = new Set<string>([
  Feature.SSO_CUSTOM,
  Feature.SSO_GOOGLE,
  Feature.MFA,
  Feature.SECURITY_SETTINGS,
  Feature.SCIM,
  Feature.AI,
  Feature.MCP,
  Feature.BASES,
]);

/** Static capability check. True when the feature ships in this build. */
export function isFeatureShipped(feature: string): boolean {
  return !STRIPPED_FEATURES.has(feature);
}

/**
 * Every feature this build ships, as raw string values. Useful for anything
 * that wants the full capability set (e.g. seeding the entitlement atom).
 */
export const SHIPPED_FEATURES: string[] = Object.values(Feature).filter(
  isFeatureShipped,
);

/**
 * Returns whether the current build ships the given feature. This is a static
 * decision for the self-hosted plane — no entitlement server is contacted.
 */
export function useHasFeature(feature: string): boolean {
  return isFeatureShipped(feature);
}

/**
 * Label shown when a feature is unavailable in this build. Kept as a hook so it
 * stays a drop-in for the former entitlement-aware upgrade label.
 */
export function useUpgradeLabel(): string {
  const { t } = useTranslation();
  return t("Not available in this build");
}
