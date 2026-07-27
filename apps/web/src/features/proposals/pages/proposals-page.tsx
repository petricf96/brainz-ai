import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ProposalsListView } from "@/features/proposals/components/proposal-list";
import type { ProposalsSearchParams } from "@/features/proposals/model/proposal-filters";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { PageContainer } from "@/app/layout/page-container";

export function ProposalsPage() {
  const { brainId } = useParams({ from: "/app/brains/$brainId/proposals" });
  const search = useSearch({ from: "/app/brains/$brainId/proposals" });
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
    <ProposalsListView
      brainId={brainId}
      accessRole={workspace.selectedBrain?.accessRole ?? null}
      search={search}
      onSearchChange={(next: ProposalsSearchParams) => {
        void navigate({
          to: "/brains/$brainId/proposals",
          params: { brainId },
          search: next,
          replace: true,
        });
      }}
    />
  );
}
