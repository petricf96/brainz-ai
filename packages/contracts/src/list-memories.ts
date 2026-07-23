import type { MemoryStatus, MemoryType } from "./memory";

export type MemoryListItem = {
  id: string;
  type: MemoryType;
  status: MemoryStatus;
  title: string;
  contentPreview: string;

  provenance: {
    sourceId: string;
    knowledgeProposalId: string;
    createdById: string;
  };

  createdAt: string;
  updatedAt: string;
};

export type ListMemoriesResponse = {
  items: MemoryListItem[];
  nextCursor: string | null;
};
