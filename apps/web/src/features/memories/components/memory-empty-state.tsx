import { Link } from "@tanstack/react-router";
import { Button } from "@/ui/button";

type MemoryEmptyStateProps = {
  brainId: string;
  filtered: boolean;
  onResetFilters: () => void;
};

export function MemoryEmptyState({
  brainId,
  filtered,
  onResetFilters,
}: MemoryEmptyStateProps) {
  if (filtered) {
    return (
      <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5">
        <p className="text-[length:var(--text-label)] font-medium text-text-primary">
          No matching Memory
        </p>
        <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
          No Memory matches the current filters.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={onResetFilters}
        >
          Reset filters
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5">
      <p className="text-[length:var(--text-label)] font-medium text-text-primary">
        No trusted Memory has been created in this Brain yet.
      </p>
      <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
        Approved Knowledge Proposals will appear here.
      </p>
      <Button asChild variant="secondary" size="sm" className="mt-3">
        <Link to="/brains/$brainId/proposals" params={{ brainId }}>
          Review proposals
        </Link>
      </Button>
    </div>
  );
}
