import type {
  GetBrainProcessingRunResponse,
  ListBrainProcessingRunsResponse,
  ProcessingRunStatus,
  ProcessingRunTrigger,
} from "@brainz/contracts";
import { httpRequest } from "@/api/client/http-client";

export type ListBrainProcessingRunsParams = {
  status?: ProcessingRunStatus;
  trigger?: ProcessingRunTrigger;
  sourceId?: string;
  provider?: string;
  cursor?: string;
  limit?: number;
  signal?: AbortSignal;
};

function appendParams(
  search: URLSearchParams,
  entries: Record<string, string | number | undefined>,
): void {
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined || value === "") {
      continue;
    }
    search.set(key, String(value));
  }
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  appendParams(search, params);
  const query = search.toString();
  return query ? `?${query}` : "";
}

export async function listBrainProcessingRunsRequest(
  brainId: string,
  params: ListBrainProcessingRunsParams = {},
): Promise<ListBrainProcessingRunsResponse> {
  const { signal, ...query } = params;
  return httpRequest<ListBrainProcessingRunsResponse>(
    `/api/brains/${brainId}/processing-runs${toQuery(query)}`,
    { method: "GET", signal },
  );
}

export async function getBrainProcessingRunRequest(
  brainId: string,
  processingRunId: string,
  options?: { signal?: AbortSignal },
): Promise<GetBrainProcessingRunResponse> {
  return httpRequest<GetBrainProcessingRunResponse>(
    `/api/brains/${brainId}/processing-runs/${processingRunId}`,
    { method: "GET", signal: options?.signal },
  );
}
