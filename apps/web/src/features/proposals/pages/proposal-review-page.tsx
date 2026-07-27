import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { BrainAccessRole } from "@brainz/contracts";
import { isApiError } from "@/api/errors/api-error";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import { proposalDetailQueryOptions } from "@/features/proposals/api/proposals-queries";
import { ProposalContent } from "@/features/proposals/components/proposal-content";
import { ProposalContext } from "@/features/proposals/components/proposal-context";
import { ProposalReviewActions } from "@/features/proposals/components/proposal-review-actions";
import { ProposalReviewResult } from "@/features/proposals/components/proposal-review-result";
import { ProposalStatusBadge } from "@/features/proposals/components/proposal-status";
import { canReviewKnowledgeProposal } from "@/features/proposals/model/proposal-permissions";
import {
  isProposalPending,
  proposalTypeLabel,
} from "@/features/proposals/model/proposal-presentation";
import { formatRelativeTime } from "@/shared/lib/datetime";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";

type ProposalReviewViewProps = {
  brainId: string;
  proposalId: string;
  accessRole: BrainAccessRole | null;
};

export function ProposalReviewView({
  brainId,
  proposalId,
  accessRole,
}: ProposalReviewViewProps) {
  const [createdMemoryId, setCreatedMemoryId] = useState<string | null>(null);
  const [concurrencyMessage, setConcurrencyMessage] = useState<string | null>(
    null,
  );
  const canReview = canReviewKnowledgeProposal(accessRole);

  const detailQuery = useQuery(
    proposalDetailQueryOptions(brainId, proposalId),
  );

  if (detailQuery.isPending) {
    return (
      <PageContainer variant="wide" className="py-[var(--page-padding-y)]">
        <p role="status" className="text-text-secondary">
          Loading proposal…
        </p>
      </PageContainer>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    const notFound =
      isApiError(detailQuery.error) && detailQuery.error.code === "NOT_FOUND";

    return (
      <PageContainer
        variant="wide"
        className="section-stack py-[var(--page-padding-y)]"
      >
        <PageHeader
          title={notFound ? "Proposal unavailable" : "Could not load proposal"}
          description={
            notFound
              ? "This proposal could not be opened with your current access."
              : isApiError(detailQuery.error)
                ? detailQuery.error.message
                : "Something went wrong."
          }
          actions={
            <Button asChild variant="secondary">
              <Link to="/brains/$brainId/proposals" params={{ brainId }}>
                Back to proposals
              </Link>
            </Button>
          }
        />
        {!notFound ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => void detailQuery.refetch()}
          >
            Retry
          </Button>
        ) : null}
      </PageContainer>
    );
  }

  const proposal = detailQuery.data;
  const created = formatRelativeTime(proposal.createdAt);
  const pending = isProposalPending(proposal.status);
  const showActions = pending && canReview;

  return (
    <PageContainer
      variant="wide"
      className="section-stack py-[var(--page-padding-y)]"
    >
      <nav
        aria-label="Breadcrumb"
        className="text-[length:var(--text-caption)] text-text-muted"
      >
        <Link
          to="/brains/$brainId/proposals"
          params={{ brainId }}
          className="hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Knowledge Proposals
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-text-secondary">Proposal review</span>
      </nav>

      <PageHeader
        title={proposal.title}
        description="Human review of AI-proposed knowledge for this Brain."
        actions={
          <Button asChild variant="secondary">
            <Link to="/brains/$brainId/proposals" params={{ brainId }}>
              Back to queue
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ProposalStatusBadge status={proposal.status} />
        <Badge tone="neutral">{proposalTypeLabel(proposal.type)}</Badge>
        <time
          dateTime={proposal.createdAt}
          title={created.absolute}
          className="text-[length:var(--text-caption)] text-text-muted"
        >
          Created {created.label}
        </time>
      </div>

      <ProposalReviewResult
        brainId={brainId}
        proposal={proposal}
        createdMemoryId={
          proposal.status === "APPROVED" ? createdMemoryId : null
        }
      />

      {concurrencyMessage ? (
        <p role="alert" className="text-[length:var(--text-label)] text-destructive">
          {concurrencyMessage}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ProposalContent content={proposal.content} />
        <div className="space-y-4">
          {showActions ? (
            <ProposalReviewActions
              brainId={brainId}
              proposal={proposal}
              onConcurrencyConflict={(message) => {
                setConcurrencyMessage(message);
                void detailQuery.refetch();
              }}
              onApproved={(memoryId) => {
                setConcurrencyMessage(null);
                setCreatedMemoryId(memoryId);
              }}
            />
          ) : pending && !canReview ? (
            <p className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3 text-[length:var(--text-label)] text-text-secondary">
              You can view this proposal. Approve and reject require Editor
              access or higher.
            </p>
          ) : null}
        </div>
      </div>

      <ProposalContext brainId={brainId} proposal={proposal} />
    </PageContainer>
  );
}
