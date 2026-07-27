import {
  infiniteQueryOptions,
  queryOptions,
} from "@tanstack/react-query";
import {
  getKnowledgeProposalRequest,
  listKnowledgeProposalsRequest,
} from "@/api/knowledge/proposals-api";
import {
  normalizeProposalListFilters,
  proposalsQueryKeys,
  type ProposalListFilters,
} from "@/features/proposals/api/proposals-query-keys";

export function pendingProposalsQueryOptions(brainId: string, limit = 10) {
  return queryOptions({
    queryKey: proposalsQueryKeys.pending(brainId, limit),
    queryFn: ({ signal }) =>
      listKnowledgeProposalsRequest(brainId, {
        status: "PENDING_REVIEW",
        limit,
        signal,
      }),
    enabled: Boolean(brainId),
  });
}

export function proposalsListQueryOptions(
  brainId: string,
  filters: ProposalListFilters = {},
) {
  const normalized = normalizeProposalListFilters(filters);
  return queryOptions({
    queryKey: proposalsQueryKeys.list(brainId, normalized),
    queryFn: ({ signal }) =>
      listKnowledgeProposalsRequest(brainId, { ...normalized, signal }),
    enabled: Boolean(brainId),
  });
}

export function proposalsInfiniteQueryOptions(
  brainId: string,
  filters: ProposalListFilters = {},
) {
  const normalized = normalizeProposalListFilters(filters);
  return infiniteQueryOptions({
    queryKey: proposalsQueryKeys.list(brainId, normalized),
    queryFn: ({ pageParam, signal }) =>
      listKnowledgeProposalsRequest(brainId, {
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

export function proposalDetailQueryOptions(
  brainId: string,
  proposalId: string,
) {
  return queryOptions({
    queryKey: proposalsQueryKeys.detail(brainId, proposalId),
    queryFn: ({ signal }) =>
      getKnowledgeProposalRequest(brainId, proposalId, { signal }),
    enabled: Boolean(brainId && proposalId),
  });
}
