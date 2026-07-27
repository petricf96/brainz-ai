import { Link } from "@tanstack/react-router";
import { Button } from "@/ui/button";

type ProcessingEmptyStateProps = {
  brainId: string;
  filtered: boolean;
  onResetFilters: () => void;
};

export function ProcessingEmptyState({
  brainId,
  filtered,
  onResetFilters,
}: ProcessingEmptyStateProps) {
  if (filtered) {
    return (
      <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-8 text-center">
        <p className="text-[length:var(--text-label)] font-medium text-text-primary">
          No processing runs match these filters.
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
    <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-8 text-center">
      <p className="text-[length:var(--text-label)] font-medium text-text-primary">
        No processing runs yet
      </p>
      <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
        Submit a Source to start building trusted knowledge.
      </p>
      <Button asChild variant="secondary" size="sm" className="mt-3">
        <Link to="/brains/$brainId/sources" params={{ brainId }}>
          Go to Sources
        </Link>
      </Button>
    </div>
  );
}
