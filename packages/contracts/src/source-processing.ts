export type SourceType = "PLAIN_TEXT";

export type SourceStatus = "ACTIVE" | "ARCHIVED";

export type ProcessingRunStatus =
  | "PENDING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export type ProcessingRunTrigger = "SOURCE_SUBMITTED" | "MANUAL_RETRY";

export type SourceProcessingStatusFilter =
  | ProcessingRunStatus
  | "NOT_PROCESSED";
