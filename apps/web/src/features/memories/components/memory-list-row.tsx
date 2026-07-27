import type { MemoryListItem } from "@brainz/contracts";
import { Link } from "@tanstack/react-router";
import { MemoryStatusBadge } from "@/features/memories/components/memory-status";
import {
  memoryDisplayTitle,
  memoryTypeLabel,
} from "@/features/memories/model/memory-presentation";
import { formatRelativeTime } from "@/shared/lib/datetime";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { cn } from "@/shared/lib/utils";

type MemoryListRowProps = {
  brainId: string;
  item: MemoryListItem;
  className?: string;
};

export function MemoryListRow({
  brainId,
  item,
  className,
}: MemoryListRowProps) {
  const created = formatRelativeTime(item.createdAt);
  const title = memoryDisplayTitle(item.title, item.type);

  return (
    <tr
      className={cn(
        "border-b border-border last:border-b-0 hover:bg-accent/40",
        className,
      )}
    >
      <td className="px-3 py-3 align-top">
        <Link
          to="/brains/$brainId/memory/$memoryId"
          params={{ brainId, memoryId: item.id }}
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
        <Badge tone="neutral">{memoryTypeLabel(item.type)}</Badge>
      </td>
      <td className="px-3 py-3 align-top">
        <MemoryStatusBadge status={item.status} />
      </td>
      <td className="hidden px-3 py-3 align-top md:table-cell">
        <Link
          to="/brains/$brainId/sources/$sourceId"
          params={{ brainId, sourceId: item.provenance.sourceId }}
          className="text-[length:var(--text-label)] text-text-secondary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          View Source
        </Link>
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
            to="/brains/$brainId/memory/$memoryId"
            params={{ brainId, memoryId: item.id }}
          >
            Open
          </Link>
        </Button>
      </td>
    </tr>
  );
}

export function MemoryListCard({ brainId, item }: MemoryListRowProps) {
  const created = formatRelativeTime(item.createdAt);
  const title = memoryDisplayTitle(item.title, item.type);

  return (
    <li className="rounded-[var(--radius-md)] border border-border bg-surface p-3">
      <Link
        to="/brains/$brainId/memory/$memoryId"
        params={{ brainId, memoryId: item.id }}
        className="block rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[length:var(--text-label)] font-medium text-text-primary">
            {title}
          </p>
          <MemoryStatusBadge status={item.status} />
        </div>
        <p className="mt-1 line-clamp-2 text-[length:var(--text-caption)] text-text-muted">
          {item.contentPreview}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[length:var(--text-caption)] text-text-muted">
          <Badge tone="neutral">{memoryTypeLabel(item.type)}</Badge>
          <time dateTime={item.createdAt} title={created.absolute}>
            {created.label}
          </time>
        </div>
      </Link>
      <div className="mt-3 flex gap-2">
        <Button asChild variant="secondary" size="sm" className="flex-1">
          <Link
            to="/brains/$brainId/memory/$memoryId"
            params={{ brainId, memoryId: item.id }}
          >
            Open
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link
            to="/brains/$brainId/sources/$sourceId"
            params={{ brainId, sourceId: item.provenance.sourceId }}
          >
            Source
          </Link>
        </Button>
      </div>
    </li>
  );
}
