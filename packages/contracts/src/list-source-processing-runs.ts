import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
} from "./source-processing";

export type ProcessingRunListItem = {
  id: string;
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

export type ListSourceProcessingRunsResponse = {
  items: ProcessingRunListItem[];
  nextCursor: string | null;
};
