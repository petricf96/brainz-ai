import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";

type PlaceholderPageProps = {
  title: string;
  description: string;
  variant?: "standard" | "wide" | "focused";
};

export function PlaceholderPage({
  title,
  description,
  variant = "standard",
}: PlaceholderPageProps) {
  return (
    <PageContainer variant={variant}>
      <PageHeader title={title} description={description} />
      <div className="section-stack">
        <section className="rounded-[var(--radius-md)] border border-border bg-surface p-[var(--card-padding)] shadow-xs">
          <h2 className="text-[length:var(--text-section)] font-medium text-text-primary">
            Workspace surface
          </h2>
          <p className="mt-1 text-text-secondary">
            Placeholder content for shell verification. Replace with feature UI.
          </p>
        </section>
        <section className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-subtle p-[var(--card-padding)]">
          <h2 className="text-[length:var(--text-label)] font-medium text-text-primary">
            Secondary surface
          </h2>
          <p className="mt-1 text-[length:var(--text-caption)] text-text-muted">
            Demonstrates surface hierarchy and page spacing. Wide variant is used
            where future tables need horizontal room.
          </p>
        </section>
      </div>
    </PageContainer>
  );
}
