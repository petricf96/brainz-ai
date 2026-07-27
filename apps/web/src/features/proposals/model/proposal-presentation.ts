import type {
  BrainAccessRole,
  KnowledgeProposalStatus,
  KnowledgeProposalType,
  ProcessingRunTrigger,
} from "@brainz/contracts";
import { canEditBrain } from "@/features/workspace/model/permission-helpers";

/** Backend reject reason max length (trimmed). */
export const MAX_REJECTION_REASON_LENGTH = 1_000;

export function canReviewKnowledgeProposal(
  accessRole: BrainAccessRole | null | undefined,
): boolean {
  return accessRole ? canEditBrain(accessRole) : false;
}

export function isProposalPending(
  status: KnowledgeProposalStatus | string,
): boolean {
  return status === "PENDING_REVIEW";
}

export function isProposalTerminal(
  status: KnowledgeProposalStatus | string,
): boolean {
  return status === "APPROVED" || status === "REJECTED";
}

export function proposalStatusLabel(
  status: KnowledgeProposalStatus | string | null | undefined,
): string {
  switch (status) {
    case "PENDING_REVIEW":
      return "Pending review";
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    default:
      return status ? "Unknown status" : "Unknown status";
  }
}

export function proposalTypeLabel(
  type: KnowledgeProposalType | string | null | undefined,
): string {
  switch (type) {
    case "FACT":
      return "Fact";
    case "DECISION":
      return "Decision";
    case "PROCEDURE":
      return "Procedure";
    default:
      return type ? "Unknown type" : "Unknown type";
  }
}

const proposalStatusToneMap = {
  PENDING_REVIEW: "warning",
  APPROVED: "success",
  REJECTED: "danger",
} as const;

export function proposalStatusTone(
  status: KnowledgeProposalStatus | string | null | undefined,
): "neutral" | "info" | "success" | "warning" | "danger" {
  if (status && status in proposalStatusToneMap) {
    return proposalStatusToneMap[status as keyof typeof proposalStatusToneMap];
  }
  return "neutral";
}

export function processingRunTriggerLabel(
  trigger: ProcessingRunTrigger | string | null | undefined,
): string {
  switch (trigger) {
    case "SOURCE_SUBMITTED":
      return "Source submitted";
    case "MANUAL_RETRY":
      return "Manual retry";
    default:
      return trigger ? "Unknown trigger" : "—";
  }
}

export function sourceTitleFallback(title: string | null | undefined): string {
  const trimmed = title?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "Untitled source";
}

/**
 * Safe user-facing message for proposal review mutations.
 * Prefer HTTP CONFLICT (409) — backend does not currently expose
 * KNOWLEDGE_PROPOSAL_REVIEW_CONFLICT as a structured response code.
 */
export function proposalReviewErrorMessage(
  code: string | null | undefined,
  message: string | null | undefined,
  fallback = "Could not complete this review.",
): string {
  if (code === "CONFLICT") {
    const lower = (message ?? "").toLowerCase();
    if (lower.includes("archived")) {
      return "This Brain is archived. Review is not available.";
    }
    if (lower.includes("already been reviewed")) {
      return "This proposal has already been reviewed.";
    }
    return "This proposal changed while you were reviewing it. The latest version has been loaded.";
  }

  if (code === "FORBIDDEN") {
    return "You do not have permission to review this proposal.";
  }

  if (code === "NOT_FOUND") {
    return "This proposal could not be found.";
  }

  if (code === "VALIDATION") {
    return message ?? "Please check the rejection reason and try again.";
  }

  return message?.trim() || fallback;
}

export function isReviewConcurrencyConflict(
  code: string | null | undefined,
): boolean {
  return code === "CONFLICT";
}
