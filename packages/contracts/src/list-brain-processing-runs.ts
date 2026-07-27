import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
} from "./source-processing";

export type BrainProcessingRunSummary = {
  id: string;
  brainId: string;

  source: {
    id: string;
    title: string | null;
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

  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
};

export type ListBrainProcessingRunsResponse = {
  items: BrainProcessingRunSummary[];
  nextCursor: string | null;
};
