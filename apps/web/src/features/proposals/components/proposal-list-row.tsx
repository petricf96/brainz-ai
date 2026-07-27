import type { KnowledgeProposalListItem } from "@brainz/contracts";
import { Link } from "@tanstack/react-router";
import { ProposalStatusBadge } from "@/features/proposals/components/proposal-status";
import {
  proposalTypeLabel,
  sourceTitleFallback,
} from "@/features/proposals/model/proposal-presentation";
import { formatRelativeTime } from "@/shared/lib/datetime";
import { Button } from "@/ui/button";
import { Badge } from "@/ui/badge";
import { cn } from "@/shared/lib/utils";

type ProposalListRowProps = {
  brainId: string;
  item: KnowledgeProposalListItem;
  className?: string;
};

export function ProposalListRow({
  brainId,
  item,
  className,
}: ProposalListRowProps) {
  const created = formatRelativeTime(item.createdAt);
  const sourceTitle = sourceTitleFallback(item.source.title);

  return (
    <tr
      className={cn(
        "border-b border-border last:border-b-0 hover:bg-accent/40",
        className,
      )}
    >
      <td className="px-3 py-3 align-top">
        <Link
          to="/brains/$brainId/proposals/$proposalId"
          params={{ brainId, proposalId: item.id }}
          className="block min-w-0 rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block truncate text-[length:var(--text-label)] font-medium text-text-primary">
            {item.title}
          </span>
          <span className="mt-0.5 line-clamp-2 text-[length:var(--text-caption)] text-text-muted">
            {item.contentPreview}
          </span>
        </Link>
      </td>
      <td className="hidden px-3 py-3 align-top sm:table-cell">
        <Badge tone="neutral">{proposalTypeLabel(item.type)}</Badge>
      </td>
      <td className="hidden px-3 py-3 align-top md:table-cell">
        <span className="line-clamp-2 text-[length:var(--text-label)] text-text-secondary">
          {sourceTitle}
        </span>
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-caption)] text-text-muted lg:table-cell">
        Attempt {item.processingRun.attemptNumber}
      </td>
      <td className="px-3 py-3 align-top">
        <ProposalStatusBadge status={item.status} />
      </td>
      <td className="hidden px-3 py-3 align-top lg:table-cell">
        <time
          dateTime={item.createdAt}
          title={created.absolute}
          className="text-[length:var(--text-caption)] text-text-muted"
        >
          {created.label}
        </time>
      </td>
      <td className="px-3 py-3 align-top">
        <Button asChild variant="ghost" size="sm">
          <Link
            to="/brains/$brainId/proposals/$proposalId"
            params={{ brainId, proposalId: item.id }}
          >
            {item.status === "PENDING_REVIEW" ? "Review" : "Open"}
          </Link>
        </Button>
      </td>
    </tr>
  );
}

export function ProposalListCard({ brainId, item }: ProposalListRowProps) {
  const created = formatRelativeTime(item.createdAt);
  const sourceTitle = sourceTitleFallback(item.source.title);

  return (
    <li className="rounded-[var(--radius-md)] border border-border bg-surface p-3">
      <Link
        to="/brains/$brainId/proposals/$proposalId"
        params={{ brainId, proposalId: item.id }}
        className="block rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[length:var(--text-label)] font-medium text-text-primary">
            {item.title}
          </p>
          <ProposalStatusBadge status={item.status} />
        </div>
        <p className="mt-1 line-clamp-2 text-[length:var(--text-caption)] text-text-muted">
          {item.contentPreview}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[length:var(--text-caption)] text-text-muted">
          <Badge tone="neutral">{proposalTypeLabel(item.type)}</Badge>
          <span>{sourceTitle}</span>
          <time dateTime={item.createdAt} title={created.absolute}>
            {created.label}
          </time>
        </div>
      </Link>
      <div className="mt-3">
        <Button asChild variant="secondary" size="sm" className="w-full">
          <Link
            to="/brains/$brainId/proposals/$proposalId"
            params={{ brainId, proposalId: item.id }}
          >
            {item.status === "PENDING_REVIEW" ? "Review" : "Open"}
          </Link>
        </Button>
      </div>
    </li>
  );
}
