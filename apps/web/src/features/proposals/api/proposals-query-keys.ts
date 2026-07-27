import type {
  KnowledgeProposalStatus,
  KnowledgeProposalType,
} from "@brainz/contracts";

export type ProposalListFilters = {
  status?: KnowledgeProposalStatus;
  type?: KnowledgeProposalType;
  sourceId?: string;
  processingRunId?: string;
  limit?: number;
};

/**
 * Normalize filters so identical semantics share query-key identity.
 * Status defaults to PENDING_REVIEW to match backend list default and
 * dashboard pending keys (when limit also matches).
 */
export function normalizeProposalListFilters(
  filters: ProposalListFilters = {},
): ProposalListFilters {
  const normalized: ProposalListFilters = {
    status: filters.status ?? "PENDING_REVIEW",
  };
  if (filters.type) {
    normalized.type = filters.type;
  }
  if (filters.sourceId) {
    normalized.sourceId = filters.sourceId;
  }
  if (filters.processingRunId) {
    normalized.processingRunId = filters.processingRunId;
  }
  if (filters.limit !== undefined) {
    normalized.limit = filters.limit;
  }
  return normalized;
}

export const proposalsQueryKeys = {
  all: ["proposals"] as const,
  lists: () => [...proposalsQueryKeys.all, "list"] as const,
  list: (brainId: string, filters: ProposalListFilters = {}) =>
    [
      ...proposalsQueryKeys.lists(),
      brainId,
      normalizeProposalListFilters(filters),
    ] as const,
  pending: (brainId: string, limit = 10) =>
    proposalsQueryKeys.list(brainId, {
      status: "PENDING_REVIEW",
      limit,
    }),
  details: () => [...proposalsQueryKeys.all, "detail"] as const,
  detail: (brainId: string, proposalId: string) =>
    [...proposalsQueryKeys.details(), brainId, proposalId] as const,
};
