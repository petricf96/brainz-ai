import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { retryProcessingRunRequest } from "@/api/knowledge/sources-api";
import { processingQueryKeys } from "@/features/processing/api/processing-query-keys";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";

export function useRetryProcessingRunFromDetail(
  brainId: string,
  sourceId: string,
  processingRunId: string,
) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: () =>
      retryProcessingRunRequest(brainId, sourceId, processingRunId),
    onSuccess: async (response) => {
      const newRunId = response.processingRun.id;
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: processingQueryKeys.detail(brainId, processingRunId),
        }),
        queryClient.invalidateQueries({
          queryKey: [...processingQueryKeys.lists(), brainId],
        }),
        queryClient.invalidateQueries({
          queryKey: sourcesQueryKeys.detail(brainId, sourceId),
        }),
        queryClient.invalidateQueries({
          queryKey: [
            ...sourcesQueryKeys.all,
            "processing-runs",
            brainId,
            sourceId,
          ],
        }),
        queryClient.invalidateQueries({
          queryKey: sourcesQueryKeys.lists(),
        }),
      ]);

      void navigate({
        to: "/brains/$brainId/processing/$processingRunId",
        params: { brainId, processingRunId: newRunId },
      });
    },
  });
}
