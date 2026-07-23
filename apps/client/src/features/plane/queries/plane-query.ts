import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  resolvePlaneReference,
  searchPlaneReferences,
} from "@/features/plane/services/plane-service";

export function usePlaneResolveQuery(url: string, enabled: boolean) {
  return useQuery({
    queryKey: ["plane-resolve", url],
    queryFn: () => resolvePlaneReference(url),
    enabled: enabled && /^https?:\/\//i.test(url),
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function usePlaneSearchQuery(query: string, enabled: boolean) {
  return useQuery({
    queryKey: ["plane-search", query],
    queryFn: () =>
      searchPlaneReferences({
        query,
        type: "all",
        limit: 10,
      }),
    enabled: enabled && query.trim().length > 1,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30 * 1000,
  });
}
