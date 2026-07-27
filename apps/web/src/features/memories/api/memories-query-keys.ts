import type { MemoryStatus, MemoryType } from "@brainz/contracts";

export type MemoryListFilters = {
  status?: MemoryStatus;
  type?: MemoryType;
  sourceId?: string;
  knowledgeProposalId?: string;
  createdById?: string;
  limit?: number;
};

/**
 * Normalize filters so identical semantics share query-key identity.
 * Status defaults to ACTIVE to match backend list default.
 */
export function normalizeMemoryListFilters(
  filters: MemoryListFilters = {},
): MemoryListFilters {
  const normalized: MemoryListFilters = {
    status: filters.status ?? "ACTIVE",
  };
  if (filters.type) {
    normalized.type = filters.type;
  }
  if (filters.sourceId) {
    normalized.sourceId = filters.sourceId;
  }
  if (filters.knowledgeProposalId) {
    normalized.knowledgeProposalId = filters.knowledgeProposalId;
  }
  if (filters.createdById) {
    normalized.createdById = filters.createdById;
  }
  if (filters.limit !== undefined) {
    normalized.limit = filters.limit;
  }
  return normalized;
}

export const memoriesQueryKeys = {
  all: ["memories"] as const,
  lists: () => [...memoriesQueryKeys.all, "list"] as const,
  list: (brainId: string, filters: MemoryListFilters = {}) =>
    [
      ...memoriesQueryKeys.lists(),
      brainId,
      normalizeMemoryListFilters(filters),
    ] as const,
  details: () => [...memoriesQueryKeys.all, "detail"] as const,
  detail: (brainId: string, memoryId: string) =>
    [...memoriesQueryKeys.details(), brainId, memoryId] as const,
};
