import {
  infiniteQueryOptions,
  queryOptions,
} from "@tanstack/react-query";
import {
  getMemoryRequest,
  listMemoriesRequest,
} from "@/api/knowledge/memories-api";
import {
  memoriesQueryKeys,
  normalizeMemoryListFilters,
  type MemoryListFilters,
} from "@/features/memories/api/memories-query-keys";

export function memoriesInfiniteQueryOptions(
  brainId: string,
  filters: MemoryListFilters = {},
) {
  const normalized = normalizeMemoryListFilters(filters);
  return infiniteQueryOptions({
    queryKey: memoriesQueryKeys.list(brainId, normalized),
    queryFn: ({ pageParam, signal }) =>
      listMemoriesRequest(brainId, {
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
      if (next === lastPageParam) {
        return undefined;
      }
      return next;
    },
    enabled: Boolean(brainId),
  });
}

export function memoryDetailQueryOptions(brainId: string, memoryId: string) {
  return queryOptions({
    queryKey: memoriesQueryKeys.detail(brainId, memoryId),
    queryFn: ({ signal }) => getMemoryRequest(brainId, memoryId, { signal }),
    enabled: Boolean(brainId && memoryId),
  });
}
