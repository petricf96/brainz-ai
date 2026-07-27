import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { MemoriesListView } from "@/features/memories/components/memory-list";
import type { MemoriesSearchParams } from "@/features/memories/model/memory-filters";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function MemoriesPage() {
  const { brainId } = useParams({ from: "/app/brains/$brainId/memory" });
  const search = useSearch({ from: "/app/brains/$brainId/memory" });
  const navigate = useNavigate();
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
    <MemoriesListView
      brainId={brainId}
      search={search}
      onSearchChange={(next: MemoriesSearchParams) => {
        void navigate({
          to: "/brains/$brainId/memory",
          params: { brainId },
          search: next,
          replace: true,
        });
      }}
    />
  );
}
