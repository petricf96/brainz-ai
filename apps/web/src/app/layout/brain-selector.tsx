import { Link, useRouterState } from "@tanstack/react-router";
import type { BrainListItem } from "@brainz/contracts";
import {
  parseBrainRoute,
  rewriteBrainScopedPath,
} from "@/features/workspace/model/brain-route";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { Button } from "@/ui/button";
import { cn } from "@/shared/lib/utils";

type BrainSelectorProps = {
  onNavigate?: () => void;
  className?: string;
};

function BrainList({
  brains,
  activeBrainId,
  onNavigate,
  resolveHref,
}: {
  brains: readonly BrainListItem[];
  activeBrainId: string | null;
  onNavigate?: () => void;
  resolveHref: (brainId: string) => string;
}) {
  return (
    <ul className="space-y-0.5" aria-label="Brains">
      {brains.map((brain) => {
        const isActive = brain.id === activeBrainId;
        const href = resolveHref(brain.id);
        const match = href.match(/^\/brains\/([^/]+)\/([^/]+)$/);
        const feature = (match?.[2] ?? "overview") as
          | "overview"
          | "sources"
          | "processing"
          | "proposals"
          | "memory";

        return (
          <li key={brain.id}>
            <Link
              to={`/brains/$brainId/${feature}`}
              params={{ brainId: brain.id }}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              title={brain.name}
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
  );
}

export function BrainSelector({ onNavigate, className }: BrainSelectorProps) {
  const { state, brains, selectedBrainId, retryBrains } = useWorkspace();
  const pathname = useRouterState({
    select: (s) => s.location.pathname,
  });

  const resolveHref = (brainId: string) =>
    rewriteBrainScopedPath(pathname, brainId) ??
    `/brains/${brainId}/overview`;

  return (
    <div className={cn("space-y-1", className)}>
      <p className="px-2 text-[length:var(--text-caption)] font-medium tracking-wide text-sidebar-muted uppercase">
        Brains
      </p>

      {state.status === "loading-organizations" ||
      state.status === "loading-brains" ? (
        <p
          className="px-2 text-[length:var(--text-label)] text-sidebar-muted"
          role="status"
        >
          Loading Brains…
        </p>
      ) : state.status === "brains-error" ? (
        <div className="space-y-2 px-2">
          <p className="text-[length:var(--text-label)] text-sidebar-muted">
            Could not load Brains.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8"
            onClick={retryBrains}
          >
            Retry
          </Button>
        </div>
      ) : state.status === "no-organizations" ||
        state.status === "organizations-error" ? null : state.status ===
            "no-brains" ||
          brains.length === 0 ? (
        <p className="px-2 text-[length:var(--text-label)] text-sidebar-muted">
          No active Brains in this organization.
        </p>
      ) : (
        <BrainList
          brains={brains}
          activeBrainId={
            parseBrainRoute(pathname)?.brainId ?? selectedBrainId
          }
          onNavigate={onNavigate}
          resolveHref={resolveHref}
        />
      )}
    </div>
  );
}
