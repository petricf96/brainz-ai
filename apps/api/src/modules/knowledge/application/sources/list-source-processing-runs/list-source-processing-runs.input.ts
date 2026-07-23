import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
} from "@brainz/contracts";

export type ListSourceProcessingRunsInput = {
  brainId: string;
  sourceId: string;
  actorUserId: string;
  status?: ProcessingRunStatus;
  trigger?: ProcessingRunTrigger;
  cursor?: string;
  limit?: number;
};
