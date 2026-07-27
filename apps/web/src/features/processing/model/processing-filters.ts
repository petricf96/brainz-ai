import type {
  ProcessingRunStatus,
  ProcessingRunTrigger,
} from "@brainz/contracts";
import type { ProcessingListFilters } from "@/features/processing/api/processing-query-keys";
import { isUuid } from "@/shared/lib/is-uuid";

export type ProcessingSearchParams = {
  status?: ProcessingRunStatus;
  trigger?: ProcessingRunTrigger;
  sourceId?: string;
  provider?: string;
};

const PROCESSING_STATUSES = new Set<ProcessingRunStatus>([
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
]);

const PROCESSING_TRIGGERS = new Set<ProcessingRunTrigger>([
  "SOURCE_SUBMITTED",
  "MANUAL_RETRY",
]);

function asStatus(value: unknown): ProcessingRunStatus | undefined {
  return typeof value === "string" &&
    PROCESSING_STATUSES.has(value as ProcessingRunStatus)
    ? (value as ProcessingRunStatus)
    : undefined;
}

function asTrigger(value: unknown): ProcessingRunTrigger | undefined {
  return typeof value === "string" &&
    PROCESSING_TRIGGERS.has(value as ProcessingRunTrigger)
    ? (value as ProcessingRunTrigger)
    : undefined;
}

function asUuid(value: unknown): string | undefined {
  return typeof value === "string" && isUuid(value) ? value : undefined;
}

function asProvider(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function validateProcessingSearch(
  search: Record<string, unknown>,
): ProcessingSearchParams {
  return {
    status: asStatus(search.status),
    trigger: asTrigger(search.trigger),
    sourceId: asUuid(search.sourceId),
    provider: asProvider(search.provider),
  };
}

export function processingSearchToFilters(
  search: ProcessingSearchParams,
): ProcessingListFilters {
  const filters: ProcessingListFilters = {};
  if (search.status) {
    filters.status = search.status;
  }
  if (search.trigger) {
    filters.trigger = search.trigger;
  }
  if (search.sourceId) {
    filters.sourceId = search.sourceId;
  }
  if (search.provider) {
    filters.provider = search.provider;
  }
  return filters;
}

export function hasActiveProcessingFilters(
  search: ProcessingSearchParams,
): boolean {
  return Boolean(
    search.status ||
      search.trigger ||
      search.sourceId ||
      search.provider,
  );
}
