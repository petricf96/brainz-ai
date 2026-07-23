import { Button } from "@/ui/button";

type DashboardSectionErrorProps = {
  message: string;
  onRetry: () => void;
};

export function DashboardSectionError({
  message,
  onRetry,
}: DashboardSectionErrorProps) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5"
    >
      <p className="text-[length:var(--text-label)] text-text-secondary">
        {message}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={onRetry}
      >
        Retry
      </Button>
    </div>
  );
}
