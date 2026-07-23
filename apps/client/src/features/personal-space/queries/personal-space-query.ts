import {
  useMutation,
  useQuery,
  useQueryClient,
  UseQueryResult,
} from "@tanstack/react-query";
import {
  fetchOwnPersonalSpace,
  provisionPersonalSpace,
} from "@/features/personal-space/services/personal-space-service.ts";
import {
  ICreatePersonalSpaceInput,
  IPersonalSpace,
  PERSONAL_SPACE_KEY,
} from "@/features/personal-space/types/personal-space.types.ts";

/**
 * Reads the caller's personal space. Gated behind `enabled` so the request is
 * only ever issued when the personal-spaces capability is licensed — avoiding
 * a pointless round-trip for workspaces that can't use the feature.
 */
export function usePersonalSpaceQuery(
  enabled: boolean,
): UseQueryResult<IPersonalSpace | null, Error> {
  return useQuery({
    queryKey: PERSONAL_SPACE_KEY,
    queryFn: fetchOwnPersonalSpace,
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Provisions the caller's personal space. On success the freshly created space
 * is seeded into the personal-space cache and the spaces listing is
 * invalidated so the new space surfaces immediately in navigation.
 */
// TODO(cleanroom): personal-space quota + periodic "graduation nudge" digest
// ("N pages untouched 90+ days — archive/delete/publish?") — requires server-side
// quota accounting and a scheduled digest job that the spec does not provide.
export function useCreatePersonalSpaceMutation() {
  const queryClient = useQueryClient();

  return useMutation<IPersonalSpace, Error, ICreatePersonalSpaceInput>({
    mutationFn: (input) => provisionPersonalSpace(input),
    onSuccess: (space) => {
      queryClient.setQueryData(PERSONAL_SPACE_KEY, space);
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
    },
  });
}
