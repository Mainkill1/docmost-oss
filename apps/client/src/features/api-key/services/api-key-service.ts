import api from "@/lib/api-client";
import {
  IApiKey,
  IApiKeyList,
  IApiKeyListParams,
  ICreateApiKey,
  IRevokeApiKey,
  IUpdateApiKey,
} from "@/features/api-key/types/api-key.types.ts";

/**
 * Thin service layer over the four existing `api-keys` endpoints. Every call is
 * authenticated as the signed-in user and the server independently scopes each
 * operation to that user's own keys, so no owner id is ever sent from here.
 */

/** Lists the caller's own (non-revoked) keys, newest first. */
export async function listApiKeys(
  params?: IApiKeyListParams,
): Promise<IApiKeyList> {
  const req = await api.post<IApiKeyList>("/api-keys", params ?? {});
  return req.data;
}

/**
 * Creates a key and returns it. This is the ONLY response that carries the raw
 * `token`; callers must surface it once and never re-request it.
 */
export async function createApiKey(data: ICreateApiKey): Promise<IApiKey> {
  const req = await api.post<IApiKey>("/api-keys/create", data);
  return req.data;
}

/** Renames one of the caller's own keys. */
export async function updateApiKey(data: IUpdateApiKey): Promise<IApiKey> {
  const req = await api.post<IApiKey>("/api-keys/update", data);
  return req.data;
}

/** Permanently revokes (soft-deletes) one of the caller's own keys. */
export async function revokeApiKey(data: IRevokeApiKey): Promise<void> {
  await api.post("/api-keys/revoke", data);
}
