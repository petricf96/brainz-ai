import { Link } from "@tanstack/react-router";
import type { MemoryDetail } from "@brainz/contracts";
import {
  memoryTypeLabel,
  sourceTitleFallback,
} from "@/features/memories/model/memory-presentation";
import { proposalTypeLabel } from "@/features/proposals/model/proposal-presentation";
import { formatRelativeTime } from "@/shared/lib/datetime";
import { Badge } from "@/ui/badge";

type MemoryProvenanceProps = {
  brainId: string;
  memory: MemoryDetail;
};

export function MemoryProvenance({ brainId, memory }: MemoryProvenanceProps) {
  const sourceTitle = sourceTitleFallback(memory.source.title);
  const sourceCreated = formatRelativeTime(memory.source.createdAt);
  const reviewedAt = memory.proposal.reviewedAt
    ? formatRelativeTime(memory.proposal.reviewedAt)
    : null;
  const created = formatRelativeTime(memory.createdAt);
  const updated = formatRelativeTime(memory.updatedAt);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-labelledby="memory-source-heading"
        className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
      >
        <h2
          id="memory-source-heading"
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
                params={{ brainId, sourceId: memory.source.id }}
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
                dateTime={memory.source.createdAt}
                title={sourceCreated.absolute}
              >
                {sourceCreated.label}
              </time>
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="memory-proposal-heading"
        className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
      >
        <h2
          id="memory-proposal-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Knowledge Proposal
        </h2>
        <dl className="mt-3 grid gap-3">
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Title
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <Link
                to="/brains/$brainId/proposals/$proposalId"
                params={{ brainId, proposalId: memory.proposal.id }}
                className="underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {memory.proposal.title}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Type
            </dt>
            <dd>
              <Badge tone="neutral">
                {proposalTypeLabel(memory.proposal.type)}
              </Badge>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Reviewed
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              {reviewedAt && memory.proposal.reviewedAt ? (
                <time
                  dateTime={memory.proposal.reviewedAt}
                  title={reviewedAt.absolute}
                >
                  {reviewedAt.label}
                </time>
              ) : (
                "—"
              )}
            </dd>
          </div>
          {memory.proposal.reviewedById ? (
            <div>
              <dt className="text-[length:var(--text-caption)] text-text-muted">
                Reviewer id
              </dt>
              <dd className="truncate font-mono text-[length:var(--text-caption)] text-text-muted">
                {memory.proposal.reviewedById}
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section
        aria-labelledby="memory-meta-heading"
        className="rounded-[var(--radius-md)] border border-border bg-surface p-4 lg:col-span-2"
      >
        <h2
          id="memory-meta-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Memory metadata
        </h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Type
            </dt>
            <dd>
              <Badge tone="neutral">{memoryTypeLabel(memory.type)}</Badge>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Created
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <time dateTime={memory.createdAt} title={created.absolute}>
                {created.label}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Updated
            </dt>
            <dd className="text-[length:var(--text-label)] text-text-primary">
              <time dateTime={memory.updatedAt} title={updated.absolute}>
                {updated.label}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Created by
            </dt>
            <dd className="truncate font-mono text-[length:var(--text-caption)] text-text-muted">
              {memory.createdById}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[length:var(--text-caption)] text-text-muted">
              Identifier
            </dt>
            <dd className="truncate font-mono text-[length:var(--text-caption)] text-text-muted">
              {memory.id}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
