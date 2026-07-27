import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
} from "@brainz/contracts";

export type ProcessingListFilters = {
  status?: ProcessingRunStatus;
  trigger?: ProcessingRunTrigger;
  sourceId?: string;
  provider?: string;
  limit?: number;
};

export function normalizeProcessingListFilters(
  filters: ProcessingListFilters = {},
): ProcessingListFilters {
  const normalized: ProcessingListFilters = {};
  if (filters.status) {
    normalized.status = filters.status;
  }
  if (filters.trigger) {
    normalized.trigger = filters.trigger;
  }
  if (filters.sourceId) {
    normalized.sourceId = filters.sourceId;
  }
  if (filters.provider) {
    normalized.provider = filters.provider;
  }
  if (filters.limit !== undefined) {
    normalized.limit = filters.limit;
  }
  return normalized;
}

export const processingQueryKeys = {
  all: ["processing"] as const,
  lists: () => [...processingQueryKeys.all, "list"] as const,
  list: (brainId: string, filters: ProcessingListFilters = {}) =>
    [
      ...processingQueryKeys.lists(),
      brainId,
      normalizeProcessingListFilters(filters),
    ] as const,
  details: () => [...processingQueryKeys.all, "detail"] as const,
  detail: (brainId: string, processingRunId: string) =>
    [...processingQueryKeys.details(), brainId, processingRunId] as const,
};
