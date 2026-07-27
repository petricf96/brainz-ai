import { Link } from "@tanstack/react-router";
import type { AttentionViewItem } from "@/features/workspace/dashboard/mappers/dashboard-mappers";
import { cn } from "@/shared/lib/utils";

type AttentionItemProps = {
  item: AttentionViewItem;
  brainId: string;
};

export function AttentionItem({ item, brainId }: AttentionItemProps) {
  const linkClass = cn(
    "flex min-h-12 flex-col gap-1 rounded-[var(--radius)] border border-border bg-surface px-3 py-3 transition-colors",
    "hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between",
  );

  const body = (
    <>
      <div className="min-w-0 space-y-0.5">
        <p className="truncate text-[length:var(--text-label)] font-medium text-text-primary">
          {item.title}
        </p>
        <p className="text-[length:var(--text-caption)] text-text-secondary">
          {item.description}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 text-[length:var(--text-caption)] text-text-muted sm:flex-col sm:items-end">
        <span
          className={
            item.kind === "failed-source"
              ? "text-destructive"
              : "text-text-secondary"
          }
        >
          {item.statusLabel}
        </span>
        <time dateTime={item.createdAtAbsolute} title={item.createdAtAbsolute}>
          {item.createdAtLabel}
        </time>
      </div>
    </>
  );

  return (
    <li>
      {item.kind === "proposal" ? (
        <Link
          to="/brains/$brainId/proposals/$proposalId"
          params={{ brainId, proposalId: item.id }}
          className={linkClass}
        >
          {body}
        </Link>
      ) : item.hrefFeature === "sources" ? (
        <Link
          to="/brains/$brainId/sources/$sourceId"
          params={{ brainId, sourceId: item.id }}
          className={linkClass}
        >
          {body}
        </Link>
      ) : (
        <Link
          to="/brains/$brainId/processing"
          params={{ brainId }}
          className={linkClass}
        >
          {body}
        </Link>
      )}
    </li>
  );
}
