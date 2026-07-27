import { Link } from "@tanstack/react-router";
import type { KnowledgeProposalDetail } from "@brainz/contracts";
import { formatRelativeTime } from "@/shared/lib/datetime";
import { ProposalStatusBadge } from "@/features/proposals/components/proposal-status";
import { Button } from "@/ui/button";

type ProposalReviewResultProps = {
  brainId: string;
  proposal: KnowledgeProposalDetail;
  createdMemoryId?: string | null;
};

export function ProposalReviewResult({
  brainId,
  proposal,
  createdMemoryId,
}: ProposalReviewResultProps) {
  const reviewedAt = proposal.review.reviewedAt
    ? formatRelativeTime(proposal.review.reviewedAt)
    : null;

  if (proposal.status === "PENDING_REVIEW") {
    return (
      <div
        role="status"
        className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <ProposalStatusBadge status={proposal.status} />
          <p className="text-[length:var(--text-label)] text-text-secondary">
            No trusted Memory has been created yet.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ProposalStatusBadge status={proposal.status} />
        {reviewedAt ? (
          <time
            dateTime={proposal.review.reviewedAt ?? undefined}
            title={reviewedAt.absolute}
            className="text-[length:var(--text-caption)] text-text-muted"
          >
            Reviewed {reviewedAt.label}
          </time>
        ) : null}
      </div>

      {proposal.status === "APPROVED" ? (
        <div className="mt-2 space-y-2">
          <p className="text-[length:var(--text-label)] text-text-secondary">
            Approved content is trusted Brain memory.
          </p>
          {createdMemoryId ? (
            <Button asChild size="sm" variant="secondary">
              <Link
                to="/brains/$brainId/memory/$memoryId"
                params={{ brainId, memoryId: createdMemoryId }}
              >
                Open trusted Memory
              </Link>
            </Button>
          ) : (
            <p className="text-[length:var(--text-caption)] text-text-muted">
              Memory link is available immediately after approval in this
              session. Proposal detail does not currently expose the resulting
              Memory id after reload.
            </p>
          )}
        </div>
      ) : null}

      {proposal.status === "REJECTED" && proposal.review.rejectionReason ? (
        <div className="mt-2">
          <p className="text-[length:var(--text-caption)] text-text-muted">
            Rejection reason
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[length:var(--text-label)] text-text-primary">
            {proposal.review.rejectionReason}
          </p>
        </div>
      ) : null}

      {proposal.review.reviewedById ? (
        <p className="mt-2 font-mono text-[length:var(--text-caption)] text-text-muted">
          Reviewer id: {proposal.review.reviewedById}
        </p>
      ) : null}
    </div>
  );
}
