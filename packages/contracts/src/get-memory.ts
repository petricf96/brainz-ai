import type { KnowledgeProposalType } from "./list-knowledge-proposals";
import type { MemoryStatus, MemoryType } from "./memory";

export type MemoryDetail = {
  id: string;
  organizationId: string;
  brainId: string;
  type: MemoryType;
  status: MemoryStatus;
  title: string;
  content: string;

  source: {
    id: string;
    type: "PLAIN_TEXT";
    title: string | null;
    createdAt: string;
  };

  proposal: {
    id: string;
    type: KnowledgeProposalType;
    title: string;
    confidence: number | null;
    reviewedById: string | null;
    reviewedAt: string | null;
  };

  createdById: string;
  createdAt: string;
  updatedAt: string;
};

export type GetMemoryResponse = MemoryDetail;
