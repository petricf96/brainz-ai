import type {
  KnowledgeProposalStatus,
  KnowledgeProposalType,
} from "@brainz/contracts";
import type { ProposalListFilters } from "@/features/proposals/api/proposals-query-keys";
import { isUuid } from "@/shared/lib/is-uuid";

export type ProposalsSearchParams = {
  status?: KnowledgeProposalStatus;
  type?: KnowledgeProposalType;
  sourceId?: string;
  processingRunId?: string;
};

const PROPOSAL_STATUSES = new Set<KnowledgeProposalStatus>([
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
]);

const PROPOSAL_TYPES = new Set<KnowledgeProposalType>([
  "FACT",
  "DECISION",
  "PROCEDURE",
]);

function asStatus(value: unknown): KnowledgeProposalStatus | undefined {
  return typeof value === "string" &&
    PROPOSAL_STATUSES.has(value as KnowledgeProposalStatus)
    ? (value as KnowledgeProposalStatus)
    : undefined;
}

function asType(value: unknown): KnowledgeProposalType | undefined {
  return typeof value === "string" &&
    PROPOSAL_TYPES.has(value as KnowledgeProposalType)
    ? (value as KnowledgeProposalType)
    : undefined;
}

function asUuid(value: unknown): string | undefined {
  return typeof value === "string" && isUuid(value) ? value : undefined;
}

/**
 * TanStack Router validateSearch — invalid values become undefined.
 *
 * Default queue status decision: URL omits `status` for the default
 * PENDING_REVIEW view. The API layer still sends PENDING_REVIEW so list
 * keys stay aligned with the backend default and dashboard pending queries.
 */
export function validateProposalsSearch(
  search: Record<string, unknown>,
): ProposalsSearchParams {
  return {
    status: asStatus(search.status),
    type: asType(search.type),
    sourceId: asUuid(search.sourceId),
    processingRunId: asUuid(search.processingRunId),
  };
}

export function proposalsSearchToFilters(
  search: ProposalsSearchParams,
): ProposalListFilters {
  const filters: ProposalListFilters = {
    status: search.status ?? "PENDING_REVIEW",
  };
  if (search.type) {
    filters.type = search.type;
  }
  if (search.sourceId) {
    filters.sourceId = search.sourceId;
  }
  if (search.processingRunId) {
    filters.processingRunId = search.processingRunId;
  }
  return filters;
}

/** True when search differs from the default pending queue. */
export function hasActiveProposalFilters(search: ProposalsSearchParams): boolean {
  return Boolean(
    (search.status && search.status !== "PENDING_REVIEW") ||
      search.type ||
      search.sourceId ||
      search.processingRunId,
  );
}

export function isDefaultPendingQueue(search: ProposalsSearchParams): boolean {
  return !hasActiveProposalFilters(search);
}
