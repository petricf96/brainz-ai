import { useParams } from "@tanstack/react-router";
import { SourceDetailView } from "@/features/sources/pages/source-detail-page";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function SourceDetailPage() {
  const { brainId, sourceId } = useParams({
    from: "/app/brains/$brainId/sources/$sourceId",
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
    <SourceDetailView
      brainId={brainId}
      sourceId={sourceId}
      accessRole={workspace.selectedBrain?.accessRole ?? null}
    />
  );
}
