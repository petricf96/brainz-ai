import type { MemoryStatus, MemoryType } from "@brainz/contracts";
import type { MemoryListFilters } from "@/features/memories/api/memories-query-keys";
import { isUuid } from "@/shared/lib/is-uuid";

export type MemoriesSearchParams = {
  status?: MemoryStatus;
  type?: MemoryType;
  sourceId?: string;
  knowledgeProposalId?: string;
  createdById?: string;
};

const MEMORY_STATUSES = new Set<MemoryStatus>(["ACTIVE", "ARCHIVED"]);
const MEMORY_TYPES = new Set<MemoryType>(["FACT", "DECISION", "PROCEDURE"]);

function asStatus(value: unknown): MemoryStatus | undefined {
  return typeof value === "string" &&
    MEMORY_STATUSES.has(value as MemoryStatus)
    ? (value as MemoryStatus)
    : undefined;
}

function asType(value: unknown): MemoryType | undefined {
  return typeof value === "string" && MEMORY_TYPES.has(value as MemoryType)
    ? (value as MemoryType)
    : undefined;
}

function asUuid(value: unknown): string | undefined {
  return typeof value === "string" && isUuid(value) ? value : undefined;
}

/**
 * TanStack Router validateSearch — invalid values become undefined.
 *
 * Default list status decision: URL omits `status` for the default ACTIVE
 * view. The API layer still sends ACTIVE so keys stay aligned with the
 * backend default.
 */
export function validateMemoriesSearch(
  search: Record<string, unknown>,
): MemoriesSearchParams {
  return {
    status: asStatus(search.status),
    type: asType(search.type),
    sourceId: asUuid(search.sourceId),
    knowledgeProposalId: asUuid(search.knowledgeProposalId),
    createdById: asUuid(search.createdById),
  };
}

export function memoriesSearchToFilters(
  search: MemoriesSearchParams,
): MemoryListFilters {
  const filters: MemoryListFilters = {
    status: search.status ?? "ACTIVE",
  };
  if (search.type) {
    filters.type = search.type;
  }
  if (search.sourceId) {
    filters.sourceId = search.sourceId;
  }
  if (search.knowledgeProposalId) {
    filters.knowledgeProposalId = search.knowledgeProposalId;
  }
  if (search.createdById) {
    filters.createdById = search.createdById;
  }
  return filters;
}

export function hasActiveMemoryFilters(search: MemoriesSearchParams): boolean {
  return Boolean(
    (search.status && search.status !== "ACTIVE") ||
      search.type ||
      search.sourceId ||
      search.knowledgeProposalId ||
      search.createdById,
  );
}

export function isDefaultActiveMemoryQueue(
  search: MemoriesSearchParams,
): boolean {
  return !hasActiveMemoryFilters(search);
}
