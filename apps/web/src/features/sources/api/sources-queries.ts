import {
  infiniteQueryOptions,
  queryOptions,
} from "@tanstack/react-query";
import {
  getSourceRequest,
  listSourceProcessingRunsRequest,
  listSourcesRequest,
} from "@/api/knowledge/sources-api";
import {
  normalizeProcessingRunsFilters,
  normalizeSourceListFilters,
  sourcesQueryKeys,
  type ProcessingRunsFilters,
  type SourceListFilters,
} from "@/features/sources/api/sources-query-keys";

export function sourcesListQueryOptions(
  brainId: string,
  filters: SourceListFilters = {},
) {
  const normalized = normalizeSourceListFilters(filters);
  return queryOptions({
    queryKey: sourcesQueryKeys.list(brainId, normalized),
    queryFn: ({ signal }) =>
      listSourcesRequest(brainId, { ...normalized, signal }),
    enabled: Boolean(brainId),
  });
}

export function sourcesInfiniteQueryOptions(
  brainId: string,
  filters: SourceListFilters = {},
) {
  const normalized = normalizeSourceListFilters(filters);
  return infiniteQueryOptions({
    queryKey: sourcesQueryKeys.list(brainId, normalized),
    queryFn: ({ pageParam, signal }) =>
      listSourcesRequest(brainId, {
        ...normalized,
        cursor: pageParam,
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage, _pages, lastPageParam) => {
      const next = lastPage.nextCursor;
      if (!next) {
        return undefined;
      }
      // Defensive guard against repeated cursors.
      if (next === lastPageParam) {
        return undefined;
      }
      return next;
    },
    enabled: Boolean(brainId),
  });
}

export function sourceDetailQueryOptions(brainId: string, sourceId: string) {
  return queryOptions({
    queryKey: sourcesQueryKeys.detail(brainId, sourceId),
    queryFn: ({ signal }) => getSourceRequest(brainId, sourceId, { signal }),
    enabled: Boolean(brainId && sourceId),
  });
}

export function sourceProcessingRunsInfiniteQueryOptions(
  brainId: string,
  sourceId: string,
  filters: ProcessingRunsFilters = {},
) {
  const normalized = normalizeProcessingRunsFilters(filters);
  return infiniteQueryOptions({
    queryKey: sourcesQueryKeys.processingRuns(brainId, sourceId, normalized),
    queryFn: ({ pageParam, signal }) =>
      listSourceProcessingRunsRequest(brainId, sourceId, {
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
    enabled: Boolean(brainId && sourceId),
  });
}
