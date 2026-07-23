export type MemoryType = "FACT" | "DECISION" | "PROCEDURE";

export type MemoryStatus = "ACTIVE" | "ARCHIVED";

export type MemorySummary = {
  id: string;
  organizationId: string;
  brainId: string;
  sourceId: string;
  knowledgeProposalId: string;
  type: MemoryType;
  status: MemoryStatus;
  title: string;
  content: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
};
