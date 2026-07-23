import { Link } from "@tanstack/react-router";
import { BRAIN_FEATURE_NAV } from "@/shared/config/shell-navigation";
import type { BrainFeatureKey } from "@/shared/types/shell-navigation";
import { BRAIN_FEATURE_ICONS } from "@/app/layout/nav-icons";
import { cn } from "@/shared/lib/utils";

type PrimaryNavigationProps = {
  brainId: string;
  activeFeature?: BrainFeatureKey;
  onNavigate?: () => void;
  className?: string;
};

const FEATURE_TO = {
  overview: "/brains/$brainId/overview",
  sources: "/brains/$brainId/sources",
  processing: "/brains/$brainId/processing",
  proposals: "/brains/$brainId/proposals",
  memory: "/brains/$brainId/memory",
} as const;

export function PrimaryNavigation({
  brainId,
  activeFeature,
  onNavigate,
  className,
}: PrimaryNavigationProps) {
  return (
    <nav className={cn("space-y-1", className)} aria-label="Brain features">
      <p className="px-2 text-[length:var(--text-caption)] font-medium tracking-wide text-sidebar-muted uppercase">
        Features
      </p>
      <ul className="space-y-0.5">
        {BRAIN_FEATURE_NAV.map((item) => {
          const Icon = BRAIN_FEATURE_ICONS[item.key];
          const isActive = activeFeature === item.key;

          return (
            <li key={item.key}>
              <Link
                to={FEATURE_TO[item.key]}
                params={{ brainId }}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-10 items-center gap-2.5 rounded-[var(--radius)] px-2 text-[length:var(--text-label)] transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                  isActive
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon className="size-4 shrink-0 opacity-80" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
