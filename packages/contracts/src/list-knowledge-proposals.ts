export type KnowledgeProposalType =
  | "FACT"
  | "DECISION"
  | "PROCEDURE";

export type KnowledgeProposalStatus =
  | "PENDING_REVIEW"
  | "APPROVED"
  | "REJECTED";

export type KnowledgeProposalListItem = {
  id: string;
  type: KnowledgeProposalType;
  status: KnowledgeProposalStatus;
  title: string;
  contentPreview: string;
  confidence: number | null;

  source: {
    id: string;
    type: "PLAIN_TEXT";
    title: string | null;
  };

  processingRun: {
    id: string;
    attemptNumber: number;
    provider: string | null;
    model: string | null;
  };

  createdAt: string;
  reviewedAt: string | null;
};

export type ListKnowledgeProposalsResponse = {
  items: KnowledgeProposalListItem[];
  nextCursor: string | null;
};
