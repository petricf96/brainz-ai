export type KnowledgeProposalType =
  | "FACT"
  | "DECISION"
  | "PROCEDURE";

export type KnowledgeProposalStatus =
  | "PENDING_REVIEW"
  | "APPROVED"
  | "REJECTED";

export type KnowledgeProposalDetail = {
  id: string;
  organizationId: string;
  brainId: string;
  type: KnowledgeProposalType;
  status: KnowledgeProposalStatus;
  title: string;
  content: string;
  confidence: number | null;

  source: {
    id: string;
    type: "PLAIN_TEXT";
    title: string | null;
    createdAt: string;
  };

  processingRun: {
    id: string;
    attemptNumber: number;
    trigger: "SOURCE_SUBMITTED" | "MANUAL_RETRY";
    provider: string | null;
    model: string | null;
    createdAt: string;
    completedAt: string | null;
  };

  review: {
    reviewedById: string | null;
    reviewedAt: string | null;
    rejectionReason: string | null;
  };

  createdAt: string;
  updatedAt: string;
};

export type GetKnowledgeProposalResponse = KnowledgeProposalDetail;
