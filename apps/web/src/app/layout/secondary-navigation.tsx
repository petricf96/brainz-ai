import { Link } from "@tanstack/react-router";
import { SECONDARY_NAV } from "@/shared/config/shell-navigation";
import { SECONDARY_NAV_ICONS } from "@/app/layout/nav-icons";
import { cn } from "@/shared/lib/utils";

type SecondaryNavigationProps = {
  activeKey?: "settings" | "help";
  onNavigate?: () => void;
  className?: string;
};

export function SecondaryNavigation({
  activeKey,
  onNavigate,
  className,
}: SecondaryNavigationProps) {
  return (
    <nav className={cn("space-y-0.5", className)} aria-label="Secondary">
      {SECONDARY_NAV.map((item) => {
        const Icon = SECONDARY_NAV_ICONS[item.key];
        const isActive = activeKey === item.key;

        if (item.external) {
          return (
            <a
              key={item.key}
              href={item.href}
              target="_blank"
              rel="noreferrer"
              className={cn(
                "flex min-h-10 items-center gap-2.5 rounded-[var(--radius)] px-2 text-[length:var(--text-label)] text-sidebar-foreground transition-colors",
                "hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
              )}
            >
              <Icon className="size-4 shrink-0 opacity-80" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </a>
          );
        }

        return (
          <Link
            key={item.key}
            to="/settings"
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
        );
      })}
    </nav>
  );
}
