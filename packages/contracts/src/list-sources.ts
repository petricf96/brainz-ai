import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
  SourceStatus,
  SourceType,
} from "./source-processing";

export type SourceListItem = {
  id: string;
  type: SourceType;
  status: SourceStatus;
  title: string | null;
  contentPreview: string;

  submittedById: string;
  createdAt: string;

  processing: {
    latestRunId: string | null;
    status: ProcessingRunStatus | null;
    trigger: ProcessingRunTrigger | null;
    attemptNumber: number | null;
    provider: string | null;
    model: string | null;
    proposalCount: number;
    completedAt: string | null;
  };
};

export type ListSourcesResponse = {
  items: SourceListItem[];
  nextCursor: string | null;
};
