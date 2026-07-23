import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({
  title,
  description,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "mb-[var(--section-gap)] flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <h1
          className="truncate font-semibold tracking-[var(--tracking-tight)] text-text-primary"
          style={{
            fontSize: "var(--text-title)",
            lineHeight: "var(--leading-tight)",
          }}
        >
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl text-text-secondary">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-[var(--control-gap)]">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
