import type {
  GetSourceResponse,
  ListSourceProcessingRunsResponse,
  ListSourcesResponse,
  ProcessingRunStatus,
  ProcessingRunTrigger,
  RetryProcessingRunResponse,
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
  SubmitPlainTextSourceResponse,
} from "@brainz/contracts";
import { httpRequest } from "@/api/client/http-client";

export type ListSourcesParams = {
  status?: SourceStatus;
  type?: SourceType;
  submittedById?: string;
  processingStatus?: SourceProcessingStatusFilter;
  cursor?: string;
  limit?: number;
  signal?: AbortSignal;
};

export type ListProcessingRunsParams = {
  status?: ProcessingRunStatus;
  trigger?: ProcessingRunTrigger;
  cursor?: string;
  limit?: number;
  signal?: AbortSignal;
};

export type SubmitPlainTextSourceBody = {
  title?: string | null;
  content: string;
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

export async function listSourcesRequest(
  brainId: string,
  params: ListSourcesParams = {},
): Promise<ListSourcesResponse> {
  const { signal, ...query } = params;
  return httpRequest<ListSourcesResponse>(
    `/api/brains/${brainId}/sources${toQuery(query)}`,
    { method: "GET", signal },
  );
}

export async function getSourceRequest(
  brainId: string,
  sourceId: string,
  options?: { signal?: AbortSignal },
): Promise<GetSourceResponse> {
  return httpRequest<GetSourceResponse>(
    `/api/brains/${brainId}/sources/${sourceId}`,
    { method: "GET", signal: options?.signal },
  );
}

export async function submitPlainTextSourceRequest(
  brainId: string,
  body: SubmitPlainTextSourceBody,
  options?: { signal?: AbortSignal },
): Promise<SubmitPlainTextSourceResponse> {
  return httpRequest<SubmitPlainTextSourceResponse>(
    `/api/brains/${brainId}/sources`,
    {
      method: "POST",
      body: {
        content: body.content,
        ...(body.title !== undefined ? { title: body.title } : {}),
      },
      signal: options?.signal,
    },
  );
}

export async function listSourceProcessingRunsRequest(
  brainId: string,
  sourceId: string,
  params: ListProcessingRunsParams = {},
): Promise<ListSourceProcessingRunsResponse> {
  const { signal, ...query } = params;
  return httpRequest<ListSourceProcessingRunsResponse>(
    `/api/brains/${brainId}/sources/${sourceId}/processing-runs${toQuery(query)}`,
    { method: "GET", signal },
  );
}

export async function retryProcessingRunRequest(
  brainId: string,
  sourceId: string,
  processingRunId: string,
  options?: { signal?: AbortSignal },
): Promise<RetryProcessingRunResponse> {
  return httpRequest<RetryProcessingRunResponse>(
    `/api/brains/${brainId}/sources/${sourceId}/processing-runs/${processingRunId}/retry`,
    { method: "POST", signal: options?.signal },
  );
}
