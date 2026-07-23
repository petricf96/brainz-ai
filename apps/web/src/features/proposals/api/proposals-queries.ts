import { queryOptions } from "@tanstack/react-query";
import { listKnowledgeProposalsRequest } from "@/api/knowledge/proposals-api";
import { proposalsQueryKeys } from "@/features/proposals/api/proposals-query-keys";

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
