import type {
  KnowledgeProposalStatus,
  KnowledgeProposalType,
} from "@brainz/contracts";

export type ListKnowledgeProposalsInput = {
  brainId: string;
  actorUserId: string;
  status?: KnowledgeProposalStatus;
  type?: KnowledgeProposalType;
  sourceId?: string;
  processingRunId?: string;
  cursor?: string;
  limit?: number;
};
