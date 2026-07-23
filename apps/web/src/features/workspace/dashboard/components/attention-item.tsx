import { Link } from "@tanstack/react-router";
import type { AttentionViewItem } from "@/features/workspace/dashboard/mappers/dashboard-mappers";
import { cn } from "@/shared/lib/utils";

const FEATURE_TO = {
  proposals: "/brains/$brainId/proposals",
  processing: "/brains/$brainId/processing",
  sources: "/brains/$brainId/sources",
} as const;

type AttentionItemProps = {
  item: AttentionViewItem;
  brainId: string;
};

export function AttentionItem({ item, brainId }: AttentionItemProps) {
  return (
    <li>
      <Link
        to={FEATURE_TO[item.hrefFeature]}
        params={{ brainId }}
        className={cn(
          "flex min-h-12 flex-col gap-1 rounded-[var(--radius)] border border-border bg-surface px-3 py-3 transition-colors",
          "hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between",
        )}
      >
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
      </Link>
    </li>
  );
}
