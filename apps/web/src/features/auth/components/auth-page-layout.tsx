import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

type AuthPageLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthPageLayout({
  title,
  description,
  children,
  footer,
}: AuthPageLayoutProps) {
  return (
    <div className="flex min-h-[var(--app-height)] flex-col bg-background text-text-primary">
      <div className="page-padding flex flex-1 items-center justify-center py-8">
        <div className="w-full max-w-md section-stack">
          <div className="space-y-3 text-center sm:text-left">
            <Link
              to="/login"
              className="inline-flex text-[length:var(--text-caption)] font-semibold tracking-wide text-text-muted uppercase transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              BRAINZ
            </Link>
            <div className="space-y-1">
              <h1
                className="font-semibold tracking-[var(--tracking-tight)]"
                style={{
                  fontSize: "var(--text-title)",
                  lineHeight: "var(--leading-tight)",
                }}
              >
                {title}
              </h1>
              <p className="text-text-secondary">{description}</p>
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-border bg-surface p-[var(--card-padding)] shadow-sm">
            {children}
          </div>

          {footer ? (
            <div className="text-center text-[length:var(--text-label)] text-text-secondary sm:text-left">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
