import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

type DashboardSectionProps = {
  id: string;
  title: string;
  description?: string;
  count?: number;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function DashboardSection({
  id,
  title,
  description,
  count,
  actions,
  children,
  className,
}: DashboardSectionProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn("section-stack", className)}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2
            id={id}
            className="font-semibold tracking-[var(--tracking-tight)] text-text-primary"
            style={{
              fontSize: "var(--text-section)",
              lineHeight: "var(--leading-tight)",
            }}
          >
            {title}
            {typeof count === "number" && count > 0 ? (
              <span
                className="ml-2 text-[length:var(--text-label)] font-medium text-text-muted"
                aria-hidden="true"
              >
                {count}
              </span>
            ) : null}
          </h2>
          {description ? (
            <p className="text-[length:var(--text-label)] text-text-secondary">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap gap-[var(--control-gap)]">
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
