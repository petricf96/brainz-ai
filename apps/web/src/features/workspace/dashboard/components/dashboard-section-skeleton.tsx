export function DashboardSectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      className="space-y-2"
      aria-hidden="true"
      data-testid="dashboard-section-skeleton"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="h-14 animate-pulse rounded-[var(--radius)] bg-muted"
        />
      ))}
    </div>
  );
}
