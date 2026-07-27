import type {
  KnowledgeProposalStatus,
  KnowledgeProposalType,
} from "./get-knowledge-proposal";
import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
  SourceStatus,
} from "./source-processing";

export type ProcessingRunProposalSummary = {
  id: string;
  title: string;
  type: KnowledgeProposalType;
  status: KnowledgeProposalStatus;
  createdAt: string;
};

export type ProcessingRunRetryEligibility = {
  allowed: boolean;
  reason: string | null;
};

export type BrainProcessingRunDetail = {
  id: string;
  brainId: string;

  source: {
    id: string;
    title: string | null;
    status: SourceStatus;
  };

  status: ProcessingRunStatus;
  trigger: ProcessingRunTrigger;
  attemptNumber: number;

  provider: string | null;
  model: string | null;

  error: {
    code: string;
  } | null;

  proposalCount: number;
  proposals: ProcessingRunProposalSummary[];

  retryEligibility: ProcessingRunRetryEligibility;

  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
};

export type GetBrainProcessingRunResponse = BrainProcessingRunDetail;
