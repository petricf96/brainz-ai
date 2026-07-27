import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  retryProcessingRunRequest,
  submitPlainTextSourceRequest,
  type SubmitPlainTextSourceBody,
} from "@/api/knowledge/sources-api";
import { processingQueryKeys } from "@/features/processing/api/processing-query-keys";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";

export function useSubmitPlainTextSource(brainId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: SubmitPlainTextSourceBody) =>
      submitPlainTextSourceRequest(brainId, body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: sourcesQueryKeys.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: processingQueryKeys.lists(),
        }),
      ]);
    },
  });
}

export function useRetryProcessingRun(brainId: string, sourceId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (processingRunId: string) =>
      retryProcessingRunRequest(brainId, sourceId, processingRunId),
    onSuccess: async () => {
      await Promise.all([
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
        queryClient.invalidateQueries({
          queryKey: [...processingQueryKeys.lists(), brainId],
        }),
      ]);
    },
  });
}
