import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";

export type SourceListFilters = {
  status?: SourceStatus;
  type?: SourceType;
  processingStatus?: SourceProcessingStatusFilter;
  limit?: number;
};

export type ProcessingRunsFilters = {
  status?: ProcessingRunStatus;
  trigger?: ProcessingRunTrigger;
  limit?: number;
};

/** Normalize filters so identical semantics share query-key identity. */
export function normalizeSourceListFilters(
  filters: SourceListFilters = {},
): SourceListFilters {
  const normalized: SourceListFilters = {};
  if (filters.status) {
    normalized.status = filters.status;
  }
  if (filters.type) {
    normalized.type = filters.type;
  }
  if (filters.processingStatus) {
    normalized.processingStatus = filters.processingStatus;
  }
  if (filters.limit !== undefined) {
    normalized.limit = filters.limit;
  }
  return normalized;
}

export function normalizeProcessingRunsFilters(
  filters: ProcessingRunsFilters = {},
): ProcessingRunsFilters {
  const normalized: ProcessingRunsFilters = {};
  if (filters.status) {
    normalized.status = filters.status;
  }
  if (filters.trigger) {
    normalized.trigger = filters.trigger;
  }
  if (filters.limit !== undefined) {
    normalized.limit = filters.limit;
  }
  return normalized;
}

export const sourcesQueryKeys = {
  all: ["sources"] as const,
  lists: () => [...sourcesQueryKeys.all, "list"] as const,
  list: (brainId: string, filters: SourceListFilters = {}) =>
    [
      ...sourcesQueryKeys.lists(),
      brainId,
      normalizeSourceListFilters(filters),
    ] as const,
  details: () => [...sourcesQueryKeys.all, "detail"] as const,
  detail: (brainId: string, sourceId: string) =>
    [...sourcesQueryKeys.details(), brainId, sourceId] as const,
  processingRuns: (
    brainId: string,
    sourceId: string,
    filters: ProcessingRunsFilters = {},
  ) =>
    [
      ...sourcesQueryKeys.all,
      "processing-runs",
      brainId,
      sourceId,
      normalizeProcessingRunsFilters(filters),
    ] as const,
};
