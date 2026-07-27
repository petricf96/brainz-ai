import type { SourceListItem } from "@brainz/contracts";
import { Link } from "@tanstack/react-router";
import {
  isListItemRetryable,
  sourceDisplayTitle,
} from "@/features/sources/model/source-presentation";
import {
  ProcessingStatusBadge,
  SourceTypeBadge,
} from "@/features/sources/components/source-status-badge";
import { formatRelativeTime } from "@/shared/lib/datetime";
import { Button } from "@/ui/button";
import { cn } from "@/shared/lib/utils";

type SourceListRowProps = {
  brainId: string;
  item: SourceListItem;
  canRetry: boolean;
  onRetry?: (item: SourceListItem) => void;
  retryPendingId?: string | null;
  className?: string;
};

export function SourceListRow({
  brainId,
  item,
  canRetry,
  onRetry,
  retryPendingId,
  className,
}: SourceListRowProps) {
  const title = sourceDisplayTitle(item.title);
  const submitted = formatRelativeTime(item.createdAt);
  const showRetry =
    canRetry && isListItemRetryable(item) && Boolean(item.processing.latestRunId);

  return (
    <tr
      className={cn(
        "border-b border-border last:border-b-0 hover:bg-accent/40",
        className,
      )}
    >
      <td className="px-3 py-3 align-top">
        <Link
          to="/brains/$brainId/sources/$sourceId"
          params={{ brainId, sourceId: item.id }}
          className="block min-w-0 rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block truncate text-[length:var(--text-label)] font-medium text-text-primary">
            {title}
          </span>
          <span className="mt-0.5 line-clamp-2 text-[length:var(--text-caption)] text-text-muted">
            {item.contentPreview}
          </span>
        </Link>
      </td>
      <td className="hidden px-3 py-3 align-top sm:table-cell">
        <SourceTypeBadge type={item.type} />
      </td>
      <td className="px-3 py-3 align-top">
        <ProcessingStatusBadge status={item.processing.status} />
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-label)] text-text-secondary md:table-cell">
        {item.processing.proposalCount}
      </td>
      <td className="hidden px-3 py-3 align-top lg:table-cell">
        <time
          dateTime={item.createdAt}
          title={submitted.absolute}
          className="text-[length:var(--text-caption)] text-text-muted"
        >
          {submitted.label}
        </time>
      </td>
      <td className="px-3 py-3 align-top">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link
              to="/brains/$brainId/sources/$sourceId"
              params={{ brainId, sourceId: item.id }}
            >
              Open
            </Link>
          </Button>
          {showRetry ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={retryPendingId === item.processing.latestRunId}
              onClick={() => onRetry?.(item)}
            >
              {retryPendingId === item.processing.latestRunId
                ? "Retrying…"
                : "Retry"}
            </Button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

/** Mobile stacked card for the same Source row. */
export function SourceListCard({
  brainId,
  item,
  canRetry,
  onRetry,
  retryPendingId,
}: SourceListRowProps) {
  const title = sourceDisplayTitle(item.title);
  const submitted = formatRelativeTime(item.createdAt);
  const showRetry =
    canRetry && isListItemRetryable(item) && Boolean(item.processing.latestRunId);

  return (
    <li className="rounded-[var(--radius-md)] border border-border bg-surface p-3">
      <Link
        to="/brains/$brainId/sources/$sourceId"
        params={{ brainId, sourceId: item.id }}
        className="block rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[length:var(--text-label)] font-medium text-text-primary">
            {title}
          </p>
          <ProcessingStatusBadge status={item.processing.status} />
        </div>
        <p className="mt-1 line-clamp-2 text-[length:var(--text-caption)] text-text-muted">
          {item.contentPreview}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[length:var(--text-caption)] text-text-muted">
          <SourceTypeBadge type={item.type} />
          <span>{item.processing.proposalCount} proposals</span>
          <time dateTime={item.createdAt} title={submitted.absolute}>
            {submitted.label}
          </time>
        </div>
      </Link>
      <div className="mt-3 flex gap-2">
        <Button asChild variant="secondary" size="sm" className="flex-1">
          <Link
            to="/brains/$brainId/sources/$sourceId"
            params={{ brainId, sourceId: item.id }}
          >
            Open
          </Link>
        </Button>
        {showRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={retryPendingId === item.processing.latestRunId}
            onClick={() => onRetry?.(item)}
          >
            {retryPendingId === item.processing.latestRunId
              ? "Retrying…"
              : "Retry"}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
