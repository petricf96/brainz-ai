import type {
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";
import type { SourceListFilters } from "@/features/sources/api/sources-query-keys";

export type SourcesSearchParams = {
  status?: SourceStatus;
  type?: SourceType;
  processingStatus?: SourceProcessingStatusFilter;
};

const SOURCE_STATUSES = new Set<SourceStatus>(["ACTIVE", "ARCHIVED"]);
const SOURCE_TYPES = new Set<SourceType>(["PLAIN_TEXT"]);
const PROCESSING_FILTERS = new Set<SourceProcessingStatusFilter>([
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "NOT_PROCESSED",
]);

function asSourceStatus(value: unknown): SourceStatus | undefined {
  return typeof value === "string" && SOURCE_STATUSES.has(value as SourceStatus)
    ? (value as SourceStatus)
    : undefined;
}

function asSourceType(value: unknown): SourceType | undefined {
  return typeof value === "string" && SOURCE_TYPES.has(value as SourceType)
    ? (value as SourceType)
    : undefined;
}

function asProcessingStatus(
  value: unknown,
): SourceProcessingStatusFilter | undefined {
  return typeof value === "string" &&
    PROCESSING_FILTERS.has(value as SourceProcessingStatusFilter)
    ? (value as SourceProcessingStatusFilter)
    : undefined;
}

/** TanStack Router validateSearch — invalid values become undefined. */
export function validateSourcesSearch(
  search: Record<string, unknown>,
): SourcesSearchParams {
  return {
    status: asSourceStatus(search.status),
    type: asSourceType(search.type),
    processingStatus: asProcessingStatus(search.processingStatus),
  };
}

export function sourcesSearchToFilters(
  search: SourcesSearchParams,
): SourceListFilters {
  const filters: SourceListFilters = {};
  if (search.status) {
    filters.status = search.status;
  }
  if (search.type) {
    filters.type = search.type;
  }
  if (search.processingStatus) {
    filters.processingStatus = search.processingStatus;
  }
  return filters;
}

export function hasActiveSourceFilters(search: SourcesSearchParams): boolean {
  return Boolean(search.status || search.type || search.processingStatus);
}
