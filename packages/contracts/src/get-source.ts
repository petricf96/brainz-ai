import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
  SourceStatus,
  SourceType,
} from "./source-processing";

export type ProcessingRunSummary = {
  id: string;
  status: ProcessingRunStatus;
  trigger: ProcessingRunTrigger;
  attemptNumber: number;
  provider: string | null;
  model: string | null;
  errorCode: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
};

export type SourceDetail = {
  id: string;
  organizationId: string;
  brainId: string;
  type: SourceType;
  status: SourceStatus;
  title: string | null;
  content: string;
  submittedById: string;
  createdAt: string;

  processing: {
    latestRun: ProcessingRunSummary | null;
    totalRuns: number;
    proposalCount: number;
    pendingProposalCount: number;
    approvedProposalCount: number;
    rejectedProposalCount: number;
  };
};

export type GetSourceResponse = SourceDetail;
