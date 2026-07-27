import type { BrainAccessRole } from "@brainz/contracts";
import { canReviewKnowledgeProposal } from "@/features/proposals/model/proposal-presentation";

export { canReviewKnowledgeProposal };

/** Presentation-only alias kept for feature-local imports. */
export function canReviewProposal(
  accessRole: BrainAccessRole | null | undefined,
): boolean {
  return canReviewKnowledgeProposal(accessRole);
}
