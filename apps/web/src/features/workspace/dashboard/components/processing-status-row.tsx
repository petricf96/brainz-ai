import { Link } from "@tanstack/react-router";
import type { ProcessingViewItem } from "@/features/workspace/dashboard/mappers/dashboard-mappers";
import {
  processingStatusClass,
} from "@/features/workspace/dashboard/mappers/processing-status";
import { cn } from "@/shared/lib/utils";

type ProcessingStatusRowProps = {
  item: ProcessingViewItem;
  brainId: string;
};

export function ProcessingStatusRow({
  item,
  brainId,
}: ProcessingStatusRowProps) {
  return (
    <li>
      <Link
        to="/brains/$brainId/processing"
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
            {item.meta ? ` · ${item.meta}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 text-[length:var(--text-caption)] sm:flex-col sm:items-end">
          <span className={processingStatusClass(item.statusTone)}>
            {item.statusLabel}
          </span>
          <time
            className="text-text-muted"
            dateTime={item.createdAtAbsolute}
            title={item.createdAtAbsolute}
          >
            {item.createdAtLabel}
          </time>
        </div>
      </Link>
    </li>
  );
}
