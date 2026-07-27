import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ProcessingListView } from "@/features/processing/components/processing-list";
import type { ProcessingSearchParams } from "@/features/processing/model/processing-filters";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function ProcessingPage() {
  const { brainId } = useParams({ from: "/app/brains/$brainId/processing" });
  const search = useSearch({ from: "/app/brains/$brainId/processing" });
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
    <ProcessingListView
      brainId={brainId}
      search={search}
      onSearchChange={(next: ProcessingSearchParams) => {
        void navigate({
          to: "/brains/$brainId/processing",
          params: { brainId },
          search: next,
          replace: true,
        });
      }}
    />
  );
}
