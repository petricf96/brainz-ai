import type { MemorySummary } from "./memory";

export type ApproveKnowledgeProposalRequest = {
  expectedUpdatedAt: string;
  title?: string;
  content?: string;
};

export type ApproveKnowledgeProposalResponse = {
  proposal: {
    id: string;
    status: "APPROVED";
    reviewedById: string;
    reviewedAt: string;
    updatedAt: string;
  };
  memory: MemorySummary;
};
