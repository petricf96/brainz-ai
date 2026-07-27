import { Link } from "@tanstack/react-router";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import { Button } from "@/ui/button";
import type { RouteBrainStatus } from "@/features/workspace/session/workspace-provider";

type BrainRouteGateProps = {
  status: RouteBrainStatus;
  children: React.ReactNode;
};

/**
 * Route reconciliation UI for direct `/brains/:brainId/*` access.
 *
 * Archived Brains: overview may render; operational features redirect to overview
 * (handled in WorkspaceProvider). Selection switcher keeps active Brains only.
 */
export function BrainRouteGate({ status, children }: BrainRouteGateProps) {
  if (status.status === "none" || status.status === "ready") {
    return children;
  }

  if (status.status === "syncing") {
    return (
      <PageContainer variant="standard" className="py-[var(--page-padding-y)]">
        <PageHeader
          title="Opening Brain"
          description="Confirming access to this Brain."
        />
        <p className="text-[length:var(--text-body)] text-text-secondary" role="status">
          Loading workspace context…
        </p>
      </PageContainer>
    );
  }

  if (status.status === "archived") {
    return (
      <PageContainer variant="standard" className="py-[var(--page-padding-y)]">
        <PageHeader
          title={status.name}
          description="This Brain is archived. Navigation lists only active Brains."
        />
        <p className="text-[length:var(--text-body)] text-text-secondary">
          Operational features are unavailable while the Brain is archived. You
          can return to the workspace dashboard or open an active Brain from the
          sidebar.
        </p>
        <div className="mt-4">
          <Button asChild variant="secondary">
            <Link to="/home">Back to Workspace</Link>
          </Button>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="standard" className="py-[var(--page-padding-y)]">
      <PageHeader
        title="Brain unavailable"
        description="This Brain could not be opened with your current access."
      />
      <p className="text-[length:var(--text-body)] text-text-secondary">
        It may have been removed, archived beyond your access, or never shared
        with this account.
      </p>
      <div className="mt-4">
        <Button asChild variant="secondary">
          <Link to="/home">Back to Workspace</Link>
        </Button>
      </div>
    </PageContainer>
  );
}
