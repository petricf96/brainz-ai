import type { SourceProcessingStatusFilter } from "@brainz/contracts";

export const sourcesQueryKeys = {
  all: ["sources"] as const,
  lists: () => [...sourcesQueryKeys.all, "list"] as const,
  list: (
    brainId: string,
    filters: {
      processingStatus?: SourceProcessingStatusFilter;
      limit?: number;
      status?: string;
    } = {},
  ) => [...sourcesQueryKeys.lists(), brainId, filters] as const,
};
