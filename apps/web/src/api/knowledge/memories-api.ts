import type {
  GetMemoryResponse,
  ListMemoriesResponse,
  MemoryStatus,
  MemoryType,
} from "@brainz/contracts";
import { httpRequest } from "@/api/client/http-client";

export type ListMemoriesParams = {
  status?: MemoryStatus;
  type?: MemoryType;
  sourceId?: string;
  knowledgeProposalId?: string;
  createdById?: string;
  cursor?: string;
  limit?: number;
  signal?: AbortSignal;
};

function toQuery(params: ListMemoriesParams): string {
  const search = new URLSearchParams();

  if (params.status) {
    search.set("status", params.status);
  }
  if (params.type) {
    search.set("type", params.type);
  }
  if (params.sourceId) {
    search.set("sourceId", params.sourceId);
  }
  if (params.knowledgeProposalId) {
    search.set("knowledgeProposalId", params.knowledgeProposalId);
  }
  if (params.createdById) {
    search.set("createdById", params.createdById);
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

export async function listMemoriesRequest(
  brainId: string,
  params: ListMemoriesParams = {},
): Promise<ListMemoriesResponse> {
  const { signal, ...query } = params;
  return httpRequest<ListMemoriesResponse>(
    `/api/brains/${brainId}/memories${toQuery(query)}`,
    { method: "GET", signal },
  );
}

export async function getMemoryRequest(
  brainId: string,
  memoryId: string,
  options: { signal?: AbortSignal } = {},
): Promise<GetMemoryResponse> {
  return httpRequest<GetMemoryResponse>(
    `/api/brains/${brainId}/memories/${memoryId}`,
    { method: "GET", signal: options.signal },
  );
}
