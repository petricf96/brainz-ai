import type {
  BrainAccessRole,
  ProcessingRunStatus,
  ProcessingRunSummary,
  SourceListItem,
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";
import { canEditBrain } from "@/features/workspace/model/permission-helpers";

export const MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH = 240;
export const MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH = 100_000;

export function canSubmitSource(accessRole: BrainAccessRole | null | undefined): boolean {
  return accessRole ? canEditBrain(accessRole) : false;
}

export function canRetryProcessing(
  accessRole: BrainAccessRole | null | undefined,
): boolean {
  return accessRole ? canEditBrain(accessRole) : false;
}

/**
 * Backend does not expose `retryEligible`. Infer from truthful fields only:
 * latest run is FAILED or CANCELLED. Final authority remains the backend (409).
 */
export function isProcessingRunRetryable(
  latest:
    | Pick<ProcessingRunSummary, "status">
    | { status: ProcessingRunStatus | null }
    | null
    | undefined,
): boolean {
  const status = latest?.status;
  return status === "FAILED" || status === "CANCELLED";
}

export function isListItemRetryable(item: SourceListItem): boolean {
  return isProcessingRunRetryable({ status: item.processing.status });
}

export function isActiveProcessingStatus(
  status: ProcessingRunStatus | null | undefined,
): boolean {
  return status === "PENDING" || status === "RUNNING";
}

export function sourceDisplayTitle(
  title: string | null | undefined,
  fallback = "Untitled source",
): string {
  const trimmed = title?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

export function sourceStatusLabel(status: SourceStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "ARCHIVED":
      return "Archived";
    default:
      return "Unknown status";
  }
}

export function sourceTypeLabel(type: SourceType): string {
  switch (type) {
    case "PLAIN_TEXT":
      return "Plain text";
    default:
      return "Unknown type";
  }
}

export function processingStatusLabel(
  status: ProcessingRunStatus | SourceProcessingStatusFilter | null | undefined,
): string {
  switch (status) {
    case "PENDING":
      return "Pending";
    case "RUNNING":
      return "Running";
    case "SUCCEEDED":
      return "Succeeded";
    case "FAILED":
      return "Failed";
    case "CANCELLED":
      return "Cancelled";
    case "NOT_PROCESSED":
      return "Not processed";
    case null:
    case undefined:
      return "Not processed";
    default:
      return "Unknown status";
  }
}

export function processingTriggerLabel(
  trigger: string | null | undefined,
): string {
  switch (trigger) {
    case "SOURCE_SUBMITTED":
      return "Source submitted";
    case "MANUAL_RETRY":
      return "Manual retry";
    case null:
    case undefined:
      return "Unknown trigger";
    default:
      return "Unknown trigger";
  }
}

export function processingErrorLabel(
  code: string | null | undefined,
  fallbackMessage?: string | null,
): string {
  if (!code) {
    return fallbackMessage?.trim() || "Processing failed.";
  }

  switch (code) {
    case "PROCESSING_ENGINE_FAILED":
      return "Processing failed while extracting knowledge.";
    case "PROCESSING_TIMEOUT":
      return "Processing timed out.";
    case "PROCESSING_RUN_NOT_RETRYABLE":
      return "This run can no longer be retried.";
    case "PROCESSING_RUN_NOT_LATEST":
      return "Only the latest processing run can be retried.";
    case "PROCESSING_RETRY_CONFLICT":
      return "A processing run is already active for this Source.";
    case "BRAIN_ARCHIVED":
      return "This Brain is archived.";
    default:
      return fallbackMessage?.trim() || "Processing failed.";
  }
}

export function formatDuration(
  startedAt: string | null | undefined,
  endedAt: string | null | undefined,
): string | null {
  if (!startedAt || !endedAt) {
    return null;
  }
  const start = new Date(startedAt).getTime();
  const end = new Date(endedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return null;
  }
  const seconds = Math.round((end - start) / 1000);
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${minutes}m` : `${minutes}m ${rem}s`;
}
