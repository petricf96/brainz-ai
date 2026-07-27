import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  approveKnowledgeProposalRequest,
  rejectKnowledgeProposalRequest,
} from "@/api/knowledge/proposals-api";
import { memoriesQueryKeys } from "@/features/memories/api/memories-query-keys";
import { proposalsQueryKeys } from "@/features/proposals/api/proposals-query-keys";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";

async function invalidateAfterReview(
  queryClient: ReturnType<typeof useQueryClient>,
  brainId: string,
  proposalId: string,
  sourceId: string | null,
  options: { invalidateMemories?: boolean } = {},
) {
  const tasks: Array<Promise<unknown>> = [
    queryClient.invalidateQueries({
      queryKey: proposalsQueryKeys.detail(brainId, proposalId),
    }),
    queryClient.invalidateQueries({
      queryKey: [...proposalsQueryKeys.lists(), brainId],
    }),
  ];

  if (options.invalidateMemories) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: [...memoriesQueryKeys.lists(), brainId],
      }),
    );
  }

  if (sourceId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: sourcesQueryKeys.detail(brainId, sourceId),
      }),
      queryClient.invalidateQueries({
        queryKey: [...sourcesQueryKeys.lists(), brainId],
      }),
    );
  }

  await Promise.all(tasks);
}

export function useApproveKnowledgeProposal(
  brainId: string,
  proposalId: string,
  sourceId: string | null,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (expectedUpdatedAt: string) =>
      approveKnowledgeProposalRequest(brainId, proposalId, {
        expectedUpdatedAt,
      }),
    onSuccess: async () => {
      await invalidateAfterReview(queryClient, brainId, proposalId, sourceId, {
        invalidateMemories: true,
      });
    },
  });
}

export function useRejectKnowledgeProposal(
  brainId: string,
  proposalId: string,
  sourceId: string | null,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { expectedUpdatedAt: string; reason: string }) =>
      rejectKnowledgeProposalRequest(brainId, proposalId, input),
    onSuccess: async () => {
      await invalidateAfterReview(queryClient, brainId, proposalId, sourceId);
    },
  });
}

export { invalidateAfterReview };
