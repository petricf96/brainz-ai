import type {
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";

export type ListSourcesInput = {
  brainId: string;
  actorUserId: string;
  status?: SourceStatus;
  type?: SourceType;
  submittedById?: string;
  processingStatus?: SourceProcessingStatusFilter;
  cursor?: string;
  limit?: number;
};
