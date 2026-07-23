import type {
  ListSourcesResponse,
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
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

function toQuery(params: ListSourcesParams): string {
  const search = new URLSearchParams();

  if (params.status) {
    search.set("status", params.status);
  }
  if (params.type) {
    search.set("type", params.type);
  }
  if (params.submittedById) {
    search.set("submittedById", params.submittedById);
  }
  if (params.processingStatus) {
    search.set("processingStatus", params.processingStatus);
  }
  if (params.cursor) {
    search.set("cursor", params.cursor);
  }
  if (params.limit !== undefined) {
    search.set("limit", String(params.limit));
  }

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
