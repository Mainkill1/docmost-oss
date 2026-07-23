import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  UseQueryResult,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { getApiErrorMessage } from "@/lib/api-error.ts";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  updateApiKey,
} from "@/features/api-key/services/api-key-service.ts";
import {
  API_KEYS_QUERY_KEY,
  IApiKey,
  IApiKeyList,
  IApiKeyListParams,
  ICreateApiKey,
  IRevokeApiKey,
  IUpdateApiKey,
} from "@/features/api-key/types/api-key.types.ts";

/**
 * Reads the caller's own keys.
 *
 * `staleTime: 0` is deliberate: an API-key list reflects security-sensitive
 * state (what credentials exist right now), so we never treat a cached copy as
 * fresh and never let it be persisted to disk. `keepPreviousData` keeps the
 * table stable while paging.
 */
export function useApiKeysQuery(
  params?: IApiKeyListParams,
): UseQueryResult<IApiKeyList, Error> {
  return useQuery({
    queryKey: [...API_KEYS_QUERY_KEY, params ?? {}],
    queryFn: () => listApiKeys(params),
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  });
}

/**
 * Creates a key. On success the whole key-list family is invalidated so the
 * new key appears immediately. The raw token in the returned object is handed
 * back to the caller (to show once) and is intentionally NOT written into any
 * cache.
 */
export function useCreateApiKeyMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation<IApiKey, Error, ICreateApiKey>({
    mutationFn: (data) => createApiKey(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: API_KEYS_QUERY_KEY });
      notifications.show({ message: t("API key created") });
    },
    onError: (error) => {
      notifications.show({
        message: getApiErrorMessage(error, t("Failed to create API key")),
        color: "red",
      });
    },
  });
}

/** Renames a key and refreshes the list. */
export function useUpdateApiKeyMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation<IApiKey, Error, IUpdateApiKey>({
    mutationFn: (data) => updateApiKey(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: API_KEYS_QUERY_KEY });
      notifications.show({ message: t("API key updated") });
    },
    onError: (error) => {
      notifications.show({
        message: getApiErrorMessage(error, t("Failed to update API key")),
        color: "red",
      });
    },
  });
}

/** Revokes a key and refreshes the list. */
export function useRevokeApiKeyMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation<void, Error, IRevokeApiKey>({
    mutationFn: (data) => revokeApiKey(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: API_KEYS_QUERY_KEY });
      notifications.show({ message: t("API key revoked") });
    },
    onError: (error) => {
      notifications.show({
        message: getApiErrorMessage(error, t("Failed to revoke API key")),
        color: "red",
      });
    },
  });
}
