import { useParams } from "@tanstack/react-router";
import { ProcessingRunDetailView } from "@/features/processing/pages/processing-run-detail-page";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function ProcessingRunDetailPage() {
  const { brainId, processingRunId } = useParams({
    from: "/app/brains/$brainId/processing/$processingRunId",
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

  if (!workspace.isWorkspaceReady || workspace.selectedBrainId !== brainId) {
    return (
      <PageContainer variant="wide" className="py-[var(--page-padding-y)]">
        <p role="status">Loading workspace…</p>
      </PageContainer>
    );
  }

  return (
    <ProcessingRunDetailView
      brainId={brainId}
      processingRunId={processingRunId}
    />
  );
}
