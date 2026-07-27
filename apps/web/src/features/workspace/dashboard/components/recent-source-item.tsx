import { Link } from "@tanstack/react-router";
import type { RecentSourceViewItem } from "@/features/workspace/dashboard/mappers/dashboard-mappers";
import { cn } from "@/shared/lib/utils";

type RecentSourceItemProps = {
  item: RecentSourceViewItem;
  brainId: string;
};

export function RecentSourceItem({ item, brainId }: RecentSourceItemProps) {
  return (
    <li>
      <Link
        to="/brains/$brainId/sources/$sourceId"
        params={{ brainId, sourceId: item.id }}
        className={cn(
          "flex min-h-12 flex-col gap-1 rounded-[var(--radius)] border border-border bg-surface px-3 py-3 transition-colors",
          "hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between",
        )}
      >
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-[length:var(--text-label)] font-medium text-text-primary">
            {item.title}
          </p>
          <p className="line-clamp-2 text-[length:var(--text-caption)] text-text-secondary">
            {item.preview}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 text-[length:var(--text-caption)] text-text-muted sm:flex-col sm:items-end">
          <span>{item.statusLabel}</span>
          <time dateTime={item.createdAtAbsolute} title={item.createdAtAbsolute}>
            {item.createdAtLabel}
          </time>
        </div>
      </Link>
    </li>
  );
}
