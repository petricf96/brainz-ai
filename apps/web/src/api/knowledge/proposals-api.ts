import type {
  ApproveKnowledgeProposalRequest,
  ApproveKnowledgeProposalResponse,
  GetKnowledgeProposalResponse,
  KnowledgeProposalStatus,
  KnowledgeProposalType,
  ListKnowledgeProposalsResponse,
  RejectKnowledgeProposalRequest,
  RejectKnowledgeProposalResponse,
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

export async function getKnowledgeProposalRequest(
  brainId: string,
  proposalId: string,
  options: { signal?: AbortSignal } = {},
): Promise<GetKnowledgeProposalResponse> {
  return httpRequest<GetKnowledgeProposalResponse>(
    `/api/brains/${brainId}/knowledge-proposals/${proposalId}`,
    { method: "GET", signal: options.signal },
  );
}

export async function approveKnowledgeProposalRequest(
  brainId: string,
  proposalId: string,
  body: ApproveKnowledgeProposalRequest,
): Promise<ApproveKnowledgeProposalResponse> {
  return httpRequest<ApproveKnowledgeProposalResponse>(
    `/api/brains/${brainId}/knowledge-proposals/${proposalId}/approve`,
    {
      method: "POST",
      body,
    },
  );
}

export async function rejectKnowledgeProposalRequest(
  brainId: string,
  proposalId: string,
  body: RejectKnowledgeProposalRequest,
): Promise<RejectKnowledgeProposalResponse> {
  return httpRequest<RejectKnowledgeProposalResponse>(
    `/api/brains/${brainId}/knowledge-proposals/${proposalId}/reject`,
    {
      method: "POST",
      body,
    },
  );
}
