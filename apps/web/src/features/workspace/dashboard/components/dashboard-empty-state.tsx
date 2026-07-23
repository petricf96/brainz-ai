import { Button } from "@/ui/button";

type DashboardEmptyStateProps = {
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
};

export function DashboardEmptyState({
  title,
  description,
  action,
}: DashboardEmptyStateProps) {
  return (
    <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5">
      <p className="text-[length:var(--text-label)] font-medium text-text-primary">
        {title}
      </p>
      <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
        {description}
      </p>
      {action ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}
