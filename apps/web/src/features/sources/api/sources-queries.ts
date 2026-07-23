import { queryOptions } from "@tanstack/react-query";
import type { SourceProcessingStatusFilter } from "@brainz/contracts";
import { listSourcesRequest } from "@/api/knowledge/sources-api";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";

export function sourcesListQueryOptions(
  brainId: string,
  filters: {
    processingStatus?: SourceProcessingStatusFilter;
    limit?: number;
  } = {},
) {
  return queryOptions({
    queryKey: sourcesQueryKeys.list(brainId, filters),
    queryFn: ({ signal }) =>
      listSourcesRequest(brainId, {
        processingStatus: filters.processingStatus,
        limit: filters.limit,
        signal,
      }),
    enabled: Boolean(brainId),
  });
}
