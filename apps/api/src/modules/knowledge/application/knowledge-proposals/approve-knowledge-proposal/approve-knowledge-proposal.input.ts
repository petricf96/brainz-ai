export type ApproveKnowledgeProposalInput = {
  brainId: string;
  proposalId: string;
  actorUserId: string;
  expectedUpdatedAt: string;
  title?: string;
  content?: string;
};
