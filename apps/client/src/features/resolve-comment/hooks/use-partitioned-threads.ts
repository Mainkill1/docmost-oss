import { useMemo } from "react";
import { partitionThreads } from "@/features/resolve-comment/utils/resolution";
import { ResolvableThread } from "@/features/resolve-comment/types";

/**
 * Memoized open/resolved partition of a page's parent threads for the tabbed panel
 * (spec §2). Counts derive straight from array lengths, so they follow optimistic
 * state and self-correct on rollback.
 */
export function usePartitionedThreads<T extends ResolvableThread>(
  comments: T[] | undefined | null,
): { open: T[]; resolved: T[] } {
  return useMemo(() => partitionThreads(comments ?? []), [comments]);
}
