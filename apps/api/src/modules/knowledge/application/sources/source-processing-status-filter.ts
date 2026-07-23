import type { SourceProcessingStatusFilter } from "@brainz/contracts";

export const PROCESSING_RUN_STATUS_VALUES = [
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
] as const;

export const SOURCE_PROCESSING_STATUS_FILTER_VALUES = [
  ...PROCESSING_RUN_STATUS_VALUES,
  "NOT_PROCESSED",
] as const;

export function isSourceProcessingStatusFilter(
  value: string,
): value is SourceProcessingStatusFilter {
  return (SOURCE_PROCESSING_STATUS_FILTER_VALUES as readonly string[]).includes(
    value,
  );
}
