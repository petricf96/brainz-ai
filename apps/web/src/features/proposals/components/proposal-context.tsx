import { Link } from "@tanstack/react-router";
import type { KnowledgeProposalDetail } from "@brainz/contracts";
import {
  processingRunTriggerLabel,
  proposalTypeLabel,
  sourceTitleFallback,
} from "@/features/proposals/model/proposal-presentation";
import { formatDateTime, formatRelativeTime } from "@/shared/lib/datetime";
import { Badge } from "@/ui/badge";

type ProposalContextProps = {
  brainId: string;
  proposal: KnowledgeProposalDetail;
};

export function ProposalContext({ brainId, proposal }: ProposalContextProps) {
  const sourceTitle = sourceTitleFallback(proposal.source.title);
  const sourceCreated = formatRelativeTime(proposal.source.createdAt);
  const runCreated = formatRelativeTime(proposal.processingRun.createdAt);
  const proposalCreated = formatRelativeTime(proposal.createdAt);
  const proposalUpdated = formatRelativeTime(proposal.updatedAt);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-labelledby="proposal-source-heading"
        className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
      >
        <h2
          id="proposal-source-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Source
        </h2>
        <dl className="mt-3 grid gap-3">
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Title
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <Link
                to="/brains/$brainId/sources/$sourceId"
                params={{ brainId, sourceId: proposal.source.id }}
                className="underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {sourceTitle}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Type
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              Plain text
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Submitted
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <time
                dateTime={proposal.source.createdAt}
                title={sourceCreated.absolute}
              >
                {sourceCreated.label}
              </time>
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="proposal-run-heading"
        className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
      >
        <h2
          id="proposal-run-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Processing run
        </h2>
        <p className="mt-2">
          <Link
            to="/brains/$brainId/processing/$processingRunId"
            params={{ brainId, processingRunId: proposal.processingRun.id }}
            className="text-[length:var(--text-label)] text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            View processing run
          </Link>
        </p>
        <dl className="mt-3 grid gap-3">
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Attempt
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              {proposal.processingRun.attemptNumber}
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Trigger
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              {processingRunTriggerLabel(proposal.processingRun.trigger)}
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Created
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <time
                dateTime={proposal.processingRun.createdAt}
                title={runCreated.absolute}
              >
                {runCreated.label}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Completed
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              {proposal.processingRun.completedAt
                ? formatDateTime(proposal.processingRun.completedAt)
                : "—"}
            </dd>
          </div>
          {(proposal.processingRun.provider ||
            proposal.processingRun.model) && (
            <div>
              <dt className="text-[length:var(--text-caption)] text-text-muted">
                Provider / model
              </dt>
              <dd className="text-[length:var(--text-caption)] text-text-secondary">
                {[proposal.processingRun.provider, proposal.processingRun.model]
                  .filter(Boolean)
                  .join(" · ")}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section
        aria-labelledby="proposal-meta-heading"
        className="rounded-[var(--radius-md)] border border-border bg-surface p-4 lg:col-span-2"
      >
        <h2
          id="proposal-meta-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Proposal metadata
        </h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Type
            </dt>
            <dd>
              <Badge tone="neutral">{proposalTypeLabel(proposal.type)}</Badge>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Created
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <time
                dateTime={proposal.createdAt}
                title={proposalCreated.absolute}
              >
                {proposalCreated.label}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Updated
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <time
                dateTime={proposal.updatedAt}
                title={proposalUpdated.absolute}
              >
                {proposalUpdated.label}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Identifier
            </dt>
            <dd className="truncate font-mono text-[length:var(--text-caption)] text-text-muted">
              {proposal.id}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
