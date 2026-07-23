/**
 * Public API of the api-key feature module.
 *
 * Consumers (routes, settings sidebar) should import from here only — the
 * internal file layout under this folder is private and may change.
 */

// ---- Pages (route entry points) ----
export { AccountApiKeys } from "@/features/api-key/components/account-api-keys.tsx";
export { WorkspaceApiKeys } from "@/features/api-key/components/workspace-api-keys.tsx";

// ---- Composable building blocks ----
export { CreateApiKeyButton } from "@/features/api-key/components/create-api-key-button.tsx";
export { ApiKeysTable } from "@/features/api-key/components/api-keys-table.tsx";
export { ApiKeyScopeBadges } from "@/features/api-key/components/api-key-scope-badges.tsx";
export { RestrictApiKeysSetting } from "@/features/api-key/components/restrict-api-keys-setting.tsx";
export { McpHintBanner } from "@/features/api-key/components/mcp-hint-banner.tsx";

// ---- Data layer ----
export {
  useApiKeysQuery,
  useCreateApiKeyMutation,
  useUpdateApiKeyMutation,
  useRevokeApiKeyMutation,
} from "@/features/api-key/queries/api-key-query.ts";
export {
  listApiKeys,
  createApiKey,
  updateApiKey,
  revokeApiKey,
} from "@/features/api-key/services/api-key-service.ts";

// ---- Types & constants ----
export type {
  IApiKey,
  ApiKeyScope,
  ICreateApiKey,
  IUpdateApiKey,
  IRevokeApiKey,
  IApiKeyList,
  IApiKeyListParams,
} from "@/features/api-key/types/api-key.types.ts";
export {
  API_KEY_SCOPES,
  READ_ONLY_SCOPES,
  MAX_API_KEY_LIFETIME_DAYS,
  API_KEYS_QUERY_KEY,
} from "@/features/api-key/types/api-key.types.ts";
