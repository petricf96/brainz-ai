export type RejectKnowledgeProposalRequest = {
  expectedUpdatedAt: string;
  reason: string;
};

export type RejectKnowledgeProposalResponse = {
  proposal: {
    id: string;
    status: "REJECTED";
    reviewedById: string;
    reviewedAt: string;
    updatedAt: string;
  };
};
