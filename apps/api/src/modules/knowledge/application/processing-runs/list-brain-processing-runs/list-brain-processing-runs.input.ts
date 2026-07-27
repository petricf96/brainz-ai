import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
} from "@brainz/contracts";

export type ListBrainProcessingRunsInput = {
  brainId: string;
  actorUserId: string;
  status?: ProcessingRunStatus;
  trigger?: ProcessingRunTrigger;
  sourceId?: string;
  provider?: string;
  cursor?: string;
  limit?: number;
};
