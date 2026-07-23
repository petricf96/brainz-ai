import type {
  KnowledgeProposalStatus,
  KnowledgeProposalType,
  ListKnowledgeProposalsResponse,
} from "@brainz/contracts";
import { httpRequest } from "@/api/client/http-client";

export type ListKnowledgeProposalsParams = {
  status?: KnowledgeProposalStatus;
  type?: KnowledgeProposalType;
  sourceId?: string;
  processingRunId?: string;
  cursor?: string;
  limit?: number;
  signal?: AbortSignal;
};

function toQuery(params: ListKnowledgeProposalsParams): string {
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
  if (params.processingRunId) {
    search.set("processingRunId", params.processingRunId);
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

export async function listKnowledgeProposalsRequest(
  brainId: string,
  params: ListKnowledgeProposalsParams = {},
): Promise<ListKnowledgeProposalsResponse> {
  const { signal, ...query } = params;
  return httpRequest<ListKnowledgeProposalsResponse>(
    `/api/brains/${brainId}/knowledge-proposals${toQuery(query)}`,
    { method: "GET", signal },
  );
}
