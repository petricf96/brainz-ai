import { useEffect, useState, type ReactNode } from "react";
import { Menu, Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/ui/button";
import {
  applyThemePreference,
  getThemePreference,
  persistThemePreference,
  type ThemePreference,
} from "@/shared/lib/theme";
import { cn } from "@/shared/lib/utils";

type TopBarProps = {
  title: string;
  breadcrumb?: string[];
  onOpenMobileNav: () => void;
  actions?: ReactNode;
  className?: string;
};

export function TopBar({
  title,
  breadcrumb,
  onOpenMobileNav,
  actions,
  className,
}: TopBarProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex min-h-14 items-center gap-3 border-b border-border bg-background px-3 py-2 sm:px-4",
        "pt-[max(0.5rem,env(safe-area-inset-top))]",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label="Open navigation"
        onClick={onOpenMobileNav}
      >
        <Menu className="size-5" aria-hidden="true" />
      </Button>

      <div className="min-w-0 flex-1">
        {breadcrumb && breadcrumb.length > 0 ? (
          <nav
            aria-label="Breadcrumb"
            className="mb-0.5 hidden truncate text-[length:var(--text-caption)] text-text-muted md:block"
          >
            <ol className="flex items-center gap-1.5">
              {breadcrumb.map((crumb, index) => (
                <li key={`${crumb}-${index}`} className="flex items-center gap-1.5">
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-text-disabled">
                      /
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      "truncate",
                      index === breadcrumb.length - 1 && "text-text-secondary",
                    )}
                  >
                    {crumb}
                  </span>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        <p className="truncate text-[length:var(--text-section)] font-semibold text-text-primary">
          {title}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {actions}
        <ThemeToggle />
      </div>
    </header>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useState<ThemePreference>(() => getThemePreference());

  useEffect(() => {
    applyThemePreference(theme);
    persistThemePreference(theme);
  }, [theme]);

  const cycle = () => {
    const order: ThemePreference[] = ["dark", "light", "system"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const Icon = theme === "light" ? Sun : theme === "system" ? Monitor : Moon;

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={`Theme: ${theme}. Click to change.`}
      onClick={cycle}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}
