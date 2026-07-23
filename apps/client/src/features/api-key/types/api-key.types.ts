import { IUser } from "@/features/user/types/user.types.ts";
import { IPagination, QueryParams } from "@/lib/types.ts";

/**
 * A programmatic API key (bearer token) as returned by the server.
 *
 * The raw `token` is present ONLY in the create response and is never returned
 * again — the UI shows it exactly once and then discards it. Every other field
 * is safe metadata that the list/update endpoints return freely.
 */
export interface IApiKey {
  id: string;
  name: string;
  /** Raw secret. Present ONLY in the create response; never persisted. */
  token?: string;
  creatorId: string;
  workspaceId: string;
  /** ISO-8601, or null for a non-expiring key. */
  expiresAt: string | null;
  /** ISO-8601 of the last authenticated request, or null if never used. */
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Effective scope values (see {@link API_KEY_SCOPES}). */
  scopes: string[];
  /**
   * Partial creator profile, present on list responses (used for the "User"
   * column on the workspace management screen). May be absent on create/update.
   */
  creator?: Pick<IUser, "id" | "name" | "email"> & { avatarUrl?: string };
}

/**
 * The full set of scope values the server accepts. A scope is
 * `"<resource>:<action>"`. Omitting scopes on create yields all six (the
 * server default); any explicit scopes must be a subset of this set.
 */
export type ApiKeyScope =
  | "wiki:read"
  | "wiki:write"
  | "files:read"
  | "files:write"
  | "search:read"
  | "spaces:write";

export const API_KEY_SCOPES: ApiKeyScope[] = [
  "wiki:read",
  "wiki:write",
  "files:read",
  "files:write",
  "search:read",
  "spaces:write",
];

/**
 * The read-only subset of {@link API_KEY_SCOPES}. Our create flow offers this
 * as an explicit "read-only" access level — a client-side safety rail that
 * opts a token out of any write capability without needing server support.
 */
export const READ_ONLY_SCOPES: ApiKeyScope[] = [
  "wiki:read",
  "files:read",
  "search:read",
];

/**
 * Client-enforced maximum key lifetime. The create flow caps every preset and
 * the custom date picker at this ceiling. Purely a UX rail — the server does
 * not (per the spec) enforce a ceiling of its own.
 */
export const MAX_API_KEY_LIFETIME_DAYS = 365;

/** Create request body — `POST /api-keys/create`. */
export interface ICreateApiKey {
  name: string;
  /** Omit entirely for a non-expiring key (never send "" or null). */
  expiresAt?: string;
  /** Omit/empty for the server's full default scope set. */
  scopes?: ApiKeyScope[];
}

/** Update (rename) request body — `POST /api-keys/update`. */
export interface IUpdateApiKey {
  apiKeyId: string;
  name: string;
}

/** Revoke request body — `POST /api-keys/revoke`. */
export interface IRevokeApiKey {
  apiKeyId: string;
}

/** Pagination options accepted by `POST /api-keys`. */
export type IApiKeyListParams = Pick<QueryParams, "cursor" | "limit">;

/** Cursor-paginated list result from `POST /api-keys`. */
export type IApiKeyList = IPagination<IApiKey>;

/**
 * react-query cache key root for the caller's API keys. Kept as a stable tuple
 * so every mutation can invalidate the whole family with one call.
 */
export const API_KEYS_QUERY_KEY = ["api-keys"] as const;
