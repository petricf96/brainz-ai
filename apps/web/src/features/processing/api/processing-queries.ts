import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import {
  getBrainProcessingRunRequest,
  listBrainProcessingRunsRequest,
} from "@/api/knowledge/processing-api";
import {
  normalizeProcessingListFilters,
  processingQueryKeys,
  type ProcessingListFilters,
} from "@/features/processing/api/processing-query-keys";

export const ACTIVE_POLL_MS = 12_000;

export function processingDetailQueryOptions(
  brainId: string,
  processingRunId: string,
) {
  return queryOptions({
    queryKey: processingQueryKeys.detail(brainId, processingRunId),
    queryFn: ({ signal }) =>
      getBrainProcessingRunRequest(brainId, processingRunId, { signal }),
    enabled: Boolean(brainId && processingRunId),
  });
}

export function processingInfiniteQueryOptions(
  brainId: string,
  filters: ProcessingListFilters = {},
) {
  const normalized = normalizeProcessingListFilters(filters);
  return infiniteQueryOptions({
    queryKey: processingQueryKeys.list(brainId, normalized),
    queryFn: ({ pageParam, signal }) =>
      listBrainProcessingRunsRequest(brainId, {
        ...normalized,
        cursor: pageParam,
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage, _pages, lastPageParam) => {
      const next = lastPage.nextCursor;
      if (!next || next === lastPageParam) {
        return undefined;
      }
      return next;
    },
    enabled: Boolean(brainId),
  });
}
