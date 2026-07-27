import { useParams } from "@tanstack/react-router";
import { ProposalReviewView } from "@/features/proposals/pages/proposal-review-page";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function ProposalReviewPage() {
  const { brainId, proposalId } = useParams({
    from: "/app/brains/$brainId/proposals/$proposalId",
  });
  const workspace = useWorkspace();

  if (workspace.routeBrainStatus.status === "syncing") {
    return (
      <PageContainer variant="wide" className="py-[var(--page-padding-y)]">
        <p role="status">Opening Brain…</p>
      </PageContainer>
    );
  }

  if (
    workspace.routeBrainStatus.status === "unavailable" ||
    workspace.routeBrainStatus.status === "archived"
  ) {
    return null;
  }

  if (!workspace.isWorkspaceReady) {
    return (
      <PageContainer variant="wide" className="py-[var(--page-padding-y)]">
        <p role="status">Loading workspace…</p>
      </PageContainer>
    );
  }

  return (
    <ProposalReviewView
      brainId={brainId}
      proposalId={proposalId}
      accessRole={workspace.selectedBrain?.accessRole ?? null}
    />
  );
}
