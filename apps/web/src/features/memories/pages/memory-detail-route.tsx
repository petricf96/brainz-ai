import { useParams } from "@tanstack/react-router";
import { MemoryDetailView } from "@/features/memories/pages/memory-detail-page";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function MemoryDetailPage() {
  const { brainId, memoryId } = useParams({
    from: "/app/brains/$brainId/memory/$memoryId",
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

  return <MemoryDetailView brainId={brainId} memoryId={memoryId} />;
}
