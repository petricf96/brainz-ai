import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { SourcesListView } from "@/features/sources/components/source-list";
import type { SourcesSearchParams } from "@/features/sources/model/source-filters";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function SourcesPage() {
  const { brainId } = useParams({ from: "/app/brains/$brainId/sources" });
  const search = useSearch({ from: "/app/brains/$brainId/sources" });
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
    <SourcesListView
      brainId={brainId}
      accessRole={workspace.selectedBrain?.accessRole ?? null}
      search={search}
      onSearchChange={(next: SourcesSearchParams) => {
        void navigate({
          to: "/brains/$brainId/sources",
          params: { brainId },
          search: next,
          replace: true,
        });
      }}
    />
  );
}
