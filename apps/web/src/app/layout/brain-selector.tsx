import { Link } from "@tanstack/react-router";
import type { ShellBrain } from "@/shared/types/shell-navigation";
import { cn } from "@/shared/lib/utils";

type BrainSelectorProps = {
  brains: readonly ShellBrain[];
  activeBrainId: string | null;
  onNavigate?: () => void;
  className?: string;
};

export function BrainSelector({
  brains,
  activeBrainId,
  onNavigate,
  className,
}: BrainSelectorProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <p className="px-2 text-[length:var(--text-caption)] font-medium tracking-wide text-sidebar-muted uppercase">
        Brains
      </p>
      {brains.length === 0 ? (
        <p className="px-2 text-[length:var(--text-label)] text-sidebar-muted">
          No Brains available yet.
        </p>
      ) : (
        <ul className="space-y-0.5" aria-label="Brains">
          {brains.map((brain) => {
            const isActive = brain.id === activeBrainId;

            return (
              <li key={brain.id}>
                <Link
                  to="/brains/$brainId/overview"
                  params={{ brainId: brain.id }}
                  onClick={onNavigate}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 items-center rounded-[var(--radius)] px-2 text-[length:var(--text-label)] transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    isActive
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                  )}
                >
                  <span className="truncate">{brain.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
