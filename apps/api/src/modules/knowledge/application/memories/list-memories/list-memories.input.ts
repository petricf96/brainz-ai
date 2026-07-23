export type ListMemoriesInput = {
  brainId: string;
  actorUserId: string;
  status?: "ACTIVE" | "ARCHIVED";
  type?: "FACT" | "DECISION" | "PROCEDURE";
  sourceId?: string;
  knowledgeProposalId?: string;
  createdById?: string;
  cursor?: string;
  limit?: number;
};
