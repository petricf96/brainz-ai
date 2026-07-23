import { useEffect, useState } from "react";
import { cn } from "@/shared/lib/utils";
import {
  applyThemePreference,
  getThemePreference,
  persistThemePreference,
  type ThemePreference,
} from "@/shared/lib/theme";

/**
 * Development-only visual verification of the token system.
 * Not a product screen. Removable when Storybook or equivalent exists.
 */
export function TokenShowcase() {
  const [theme, setTheme] = useState<ThemePreference>(() => getThemePreference());

  useEffect(() => {
    applyThemePreference(theme);
    persistThemePreference(theme);
  }, [theme]);

  return (
    <div className="page-padding section-stack min-h-[var(--app-height)] bg-background text-text-primary">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-[length:var(--text-caption)] tracking-wide text-text-muted uppercase">
            Development only
          </p>
          <h1
            className="font-semibold tracking-[var(--tracking-tight)] text-text-primary"
            style={{ fontSize: "var(--text-title)", lineHeight: "var(--leading-tight)" }}
          >
            Design token showcase
          </h1>
          <p className="max-w-2xl text-text-secondary">
            Semantic surfaces, text, actions, and status tokens for Quiet Confidence.
            Toggle theme to verify dark (primary) and light (intentional) values.
          </p>
        </div>

        <div className="flex flex-wrap gap-[var(--control-gap)]" role="group" aria-label="Theme">
          {(["dark", "light", "system"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setTheme(option)}
              className={cn(
                "min-h-10 rounded-[var(--radius)] border px-3 text-[length:var(--text-label)] capitalize",
                theme === option
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface text-text-primary hover:bg-secondary",
              )}
            >
              {option}
            </button>
          ))}
        </div>
      </header>

      <section className="section-stack" aria-labelledby="surfaces-heading">
        <h2 id="surfaces-heading" className="text-[length:var(--text-section)] font-semibold">
          Surfaces
        </h2>
        <div className="grid gap-[var(--control-gap)] sm:grid-cols-2 lg:grid-cols-3">
          <Swatch label="background" className="bg-background border-border" />
          <Swatch label="surface" className="bg-surface border-border shadow-sm" />
          <Swatch label="surface-subtle" className="bg-surface-subtle border-border" />
          <Swatch
            label="surface-elevated"
            className="bg-surface-elevated border-border shadow-md"
          />
          <Swatch label="sidebar" className="bg-sidebar border-sidebar-border" />
          <div className="relative overflow-hidden rounded-[var(--radius-md)] border border-border">
            <div className="bg-surface p-4 text-[length:var(--text-label)]">Under overlay</div>
            <div className="absolute inset-0 flex items-center justify-center bg-surface-overlay text-[length:var(--text-label)] text-text-inverse">
              surface-overlay
            </div>
          </div>
        </div>
      </section>

      <section className="section-stack" aria-labelledby="text-heading">
        <h2 id="text-heading" className="text-[length:var(--text-section)] font-semibold">
          Text hierarchy
        </h2>
        <div className="space-y-2 rounded-[var(--radius-md)] border border-border bg-surface p-[var(--card-padding)]">
          <p className="text-text-primary">text-primary — primary body copy</p>
          <p className="text-text-secondary">text-secondary — supporting copy</p>
          <p className="text-text-muted">text-muted — meta and captions</p>
          <p className="text-text-disabled">text-disabled — unavailable</p>
          <p className="inline-block rounded-[var(--radius-sm)] bg-foreground px-2 py-1 text-text-inverse">
            text-inverse on foreground
          </p>
        </div>
      </section>

      <section className="section-stack" aria-labelledby="borders-heading">
        <h2 id="borders-heading" className="text-[length:var(--text-section)] font-semibold">
          Borders
        </h2>
        <div className="grid gap-[var(--control-gap)] sm:grid-cols-3">
          <div className="rounded-[var(--radius)] border border-border-subtle bg-surface p-4 text-[length:var(--text-label)]">
            border-subtle
          </div>
          <div className="rounded-[var(--radius)] border border-border bg-surface p-4 text-[length:var(--text-label)]">
            border
          </div>
          <div className="rounded-[var(--radius)] border border-border-strong bg-surface p-4 text-[length:var(--text-label)]">
            border-strong
          </div>
        </div>
      </section>

      <section className="section-stack" aria-labelledby="actions-heading">
        <h2 id="actions-heading" className="text-[length:var(--text-section)] font-semibold">
          Actions
        </h2>
        <div className="flex flex-wrap gap-[var(--control-gap)]">
          <button
            type="button"
            className="min-h-10 rounded-[var(--radius)] bg-primary px-4 text-[length:var(--text-label)] font-medium text-primary-foreground hover:bg-primary-hover active:bg-primary-active"
          >
            Primary
          </button>
          <button
            type="button"
            className="min-h-10 rounded-[var(--radius)] bg-secondary px-4 text-[length:var(--text-label)] font-medium text-secondary-foreground hover:bg-secondary-hover"
          >
            Secondary
          </button>
          <button
            type="button"
            className="min-h-10 rounded-[var(--radius)] bg-accent px-4 text-[length:var(--text-label)] font-medium text-accent-foreground"
          >
            Accent
          </button>
          <button
            type="button"
            className="min-h-10 rounded-[var(--radius)] bg-destructive px-4 text-[length:var(--text-label)] font-medium text-destructive-foreground"
          >
            Destructive
          </button>
          <button
            type="button"
            disabled
            className="min-h-10 rounded-[var(--radius)] bg-primary px-4 text-[length:var(--text-label)] font-medium text-primary-foreground"
          >
            Disabled
          </button>
        </div>
      </section>

      <section className="section-stack" aria-labelledby="status-heading">
        <h2 id="status-heading" className="text-[length:var(--text-section)] font-semibold">
          Semantic status
        </h2>
        <div className="grid gap-[var(--control-gap)] sm:grid-cols-2">
          <StatusCard tone="success" label="Success" detail="Completed / approved" />
          <StatusCard tone="warning" label="Warning" detail="Needs attention" />
          <StatusCard tone="destructive" label="Destructive" detail="Failed / danger" />
          <StatusCard tone="info" label="Info" detail="Informational" />
        </div>
        <p className="text-[length:var(--text-caption)] text-text-muted">
          Status meaning must also be conveyed with text or icon — never color alone.
        </p>
      </section>

      <section className="section-stack" aria-labelledby="charts-heading">
        <h2 id="charts-heading" className="text-[length:var(--text-section)] font-semibold">
          Chart series
        </h2>
        <div className="flex flex-wrap gap-[var(--control-gap)]">
          <ChartSwatch token="chart-1" className="bg-chart-1" />
          <ChartSwatch token="chart-2" className="bg-chart-2" />
          <ChartSwatch token="chart-3" className="bg-chart-3" />
          <ChartSwatch token="chart-4" className="bg-chart-4" />
          <ChartSwatch token="chart-5" className="bg-chart-5" />
        </div>
      </section>

      <section className="section-stack" aria-labelledby="radius-heading">
        <h2 id="radius-heading" className="text-[length:var(--text-section)] font-semibold">
          Radius
        </h2>
        <div className="flex flex-wrap items-end gap-4">
          <RadiusBox label="sm" className="rounded-[var(--radius-sm)]" />
          <RadiusBox label="default" className="rounded-[var(--radius)]" />
          <RadiusBox label="md" className="rounded-[var(--radius-md)]" />
          <RadiusBox label="lg" className="rounded-[var(--radius-lg)]" />
        </div>
      </section>

      <section className="section-stack" aria-labelledby="elevation-heading">
        <h2 id="elevation-heading" className="text-[length:var(--text-section)] font-semibold">
          Elevation
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-[var(--radius-md)] bg-surface-elevated p-4 shadow-sm">
            shadow-sm · raised
          </div>
          <div className="rounded-[var(--radius-md)] bg-surface-elevated p-4 shadow-md">
            shadow-md · dropdown
          </div>
          <div className="rounded-[var(--radius-md)] bg-surface-elevated p-4 shadow-lg">
            shadow-lg · dialog
          </div>
          <div className="rounded-[var(--radius-md)] bg-surface-elevated p-4 shadow-overlay">
            shadow-overlay
          </div>
        </div>
      </section>

      <section className="section-stack" aria-labelledby="forms-heading">
        <h2 id="forms-heading" className="text-[length:var(--text-section)] font-semibold">
          Form controls
        </h2>
        <form
          className="grid max-w-md gap-[var(--control-gap)] rounded-[var(--radius-md)] border border-border bg-surface p-[var(--card-padding)]"
          onSubmit={(event) => event.preventDefault()}
        >
          <label className="grid gap-1 text-[length:var(--text-label)]">
            <span className="text-text-secondary">Label</span>
            <input
              className="min-h-10 rounded-[var(--radius)] border border-input bg-background px-3 text-text-primary placeholder:text-text-muted"
              placeholder="Placeholder"
            />
          </label>
          <label className="grid gap-1 text-[length:var(--text-label)]">
            <span className="text-text-secondary">Select</span>
            <select className="min-h-10 rounded-[var(--radius)] border border-input bg-background px-3 text-text-primary">
              <option>Option A</option>
              <option>Option B</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-[length:var(--text-label)] text-text-secondary">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" />
            Checkbox with inherited typography
          </label>
          <button
            type="submit"
            className="min-h-10 rounded-[var(--radius)] bg-primary px-4 text-[length:var(--text-label)] font-medium text-primary-foreground hover:bg-primary-hover"
          >
            Submit
          </button>
        </form>
      </section>

      <section className="section-stack" aria-labelledby="mobile-heading">
        <h2 id="mobile-heading" className="text-[length:var(--text-section)] font-semibold">
          Mobile layout check
        </h2>
        <p className="text-text-secondary">
          Resize to ~320px / 375px / 768px. Page padding and single-column stacks should remain
          usable without horizontal overflow.
        </p>
        <div className="grid gap-[var(--control-gap)] rounded-[var(--radius-md)] border border-dashed border-border-strong bg-surface-subtle p-[var(--card-padding)] sm:grid-cols-2">
          <div className="rounded-[var(--radius)] border border-border bg-surface p-3 text-[length:var(--text-label)]">
            Stack item one
          </div>
          <div className="rounded-[var(--radius)] border border-border bg-surface p-3 text-[length:var(--text-label)]">
            Stack item two
          </div>
        </div>
      </section>
    </div>
  );
}

function Swatch({ label, className }: { label: string; className: string }) {
  return (
    <div
      className={cn(
        "flex min-h-24 items-end rounded-[var(--radius-md)] border p-3 text-[length:var(--text-label)]",
        className,
      )}
    >
      {label}
    </div>
  );
}

function StatusCard({
  tone,
  label,
  detail,
}: {
  tone: "success" | "warning" | "destructive" | "info";
  label: string;
  detail: string;
}) {
  const styles = {
    success: "bg-success-subtle text-success border-success/30",
    warning: "bg-warning-subtle text-warning-foreground border-warning/30",
    destructive: "bg-destructive-subtle text-destructive border-destructive/30",
    info: "bg-info-subtle text-info border-info/30",
  } as const;

  return (
    <div className={cn("rounded-[var(--radius-md)] border p-4", styles[tone])}>
      <p className="font-medium">{label}</p>
      <p className="text-[length:var(--text-caption)] opacity-90">{detail}</p>
    </div>
  );
}

function ChartSwatch({ token, className }: { token: string; className: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={cn("size-10 rounded-[var(--radius-sm)]", className)} title={token} />
      <span className="text-[length:var(--text-caption)] text-text-muted">{token}</span>
    </div>
  );
}

function RadiusBox({ label, className }: { label: string; className: string }) {
  return (
    <div
      className={cn(
        "flex size-16 items-center justify-center border border-border bg-surface text-[length:var(--text-caption)]",
        className,
      )}
    >
      {label}
    </div>
  );
}
