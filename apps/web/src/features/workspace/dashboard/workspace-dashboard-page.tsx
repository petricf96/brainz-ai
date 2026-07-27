import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { ListSourcesResponse } from "@brainz/contracts";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import { AttentionItem } from "@/features/workspace/dashboard/components/attention-item";
import { DashboardEmptyState } from "@/features/workspace/dashboard/components/dashboard-empty-state";
import { DashboardSection } from "@/features/workspace/dashboard/components/dashboard-section";
import { DashboardSectionError } from "@/features/workspace/dashboard/components/dashboard-section-error";
import { DashboardSectionSkeleton } from "@/features/workspace/dashboard/components/dashboard-section-skeleton";
import { ProcessingStatusRow } from "@/features/workspace/dashboard/components/processing-status-row";
import { QuickActions } from "@/features/workspace/dashboard/components/quick-actions";
import { RecentSourceItem } from "@/features/workspace/dashboard/components/recent-source-item";
import {
  mapFailedSourceToAttention,
  mapPendingProposalToAttention,
  mapSourceToProcessingRow,
  mapSourceToRecentItem,
} from "@/features/workspace/dashboard/mappers/dashboard-mappers";
import { pendingProposalsQueryOptions } from "@/features/proposals/api/proposals-queries";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";
import { sourcesListQueryOptions } from "@/features/sources/api/sources-queries";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { Button } from "@/ui/button";

const ACTIVE_POLL_MS = 12_000;

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() =>
    typeof document === "undefined"
      ? true
      : document.visibilityState !== "hidden",
  );

  useEffect(() => {
    const onChange = () => {
      setVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  return visible;
}

export function WorkspaceDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const workspace = useWorkspace();
  const documentVisible = useDocumentVisible();

  const workspaceState = workspace.state;
  const queryBrainId =
    workspaceState.status === "ready" ? workspaceState.brain.id : null;
  const focusBrain =
    workspaceState.status === "ready" ? workspaceState.brain : null;
  const orgLabel =
    workspace.selectedOrganization?.name ??
    (workspaceState.status === "no-organizations"
      ? null
      : workspaceState.status === "loading-organizations"
        ? null
        : "Workspace");

  const activePollInterval = (status: "PENDING" | "RUNNING") => {
    if (!queryBrainId || !documentVisible) {
      return false as const;
    }

    return () => {
      const pending =
        queryClient.getQueryData<ListSourcesResponse>(
          sourcesQueryKeys.list(queryBrainId, {
            processingStatus: "PENDING",
            limit: 10,
          }),
        )?.items.length ?? 0;
      const running =
        queryClient.getQueryData<ListSourcesResponse>(
          sourcesQueryKeys.list(queryBrainId, {
            processingStatus: "RUNNING",
            limit: 10,
          }),
        )?.items.length ?? 0;

      void status;
      return pending + running > 0 ? ACTIVE_POLL_MS : false;
    };
  };

  const proposalsQuery = useQuery({
    ...pendingProposalsQueryOptions(queryBrainId ?? "", 10),
    enabled: Boolean(queryBrainId),
  });

  const failedSourcesQuery = useQuery({
    ...sourcesListQueryOptions(queryBrainId ?? "", {
      processingStatus: "FAILED",
      limit: 10,
    }),
    enabled: Boolean(queryBrainId),
  });

  const pendingSourcesQuery = useQuery({
    ...sourcesListQueryOptions(queryBrainId ?? "", {
      processingStatus: "PENDING",
      limit: 10,
    }),
    enabled: Boolean(queryBrainId),
    refetchInterval: activePollInterval("PENDING"),
  });

  const runningSourcesQuery = useQuery({
    ...sourcesListQueryOptions(queryBrainId ?? "", {
      processingStatus: "RUNNING",
      limit: 10,
    }),
    enabled: Boolean(queryBrainId),
    refetchInterval: activePollInterval("RUNNING"),
  });

  const recentSourcesQuery = useQuery({
    ...sourcesListQueryOptions(queryBrainId ?? "", { limit: 8 }),
    enabled: Boolean(queryBrainId),
  });

  const attentionItems = useMemo(() => {
    const proposals = (proposalsQuery.data?.items ?? []).map(
      mapPendingProposalToAttention,
    );
    const failed = (failedSourcesQuery.data?.items ?? []).map(
      mapFailedSourceToAttention,
    );
    return [...proposals, ...failed];
  }, [proposalsQuery.data, failedSourcesQuery.data]);

  const inProgressItems = useMemo(() => {
    const pending = pendingSourcesQuery.data?.items ?? [];
    const running = runningSourcesQuery.data?.items ?? [];
    const byId = new Map(
      [...pending, ...running].map((item) => [
        item.id,
        mapSourceToProcessingRow(item),
      ]),
    );
    return [...byId.values()];
  }, [pendingSourcesQuery.data, runningSourcesQuery.data]);

  const recentItems = useMemo(
    () => (recentSourcesQuery.data?.items ?? []).map(mapSourceToRecentItem),
    [recentSourcesQuery.data],
  );

  const attentionLoading =
    Boolean(queryBrainId) &&
    (proposalsQuery.isPending || failedSourcesQuery.isPending);
  const attentionError =
    proposalsQuery.isError || failedSourcesQuery.isError
      ? "Could not load items that need attention."
      : null;

  const inProgressLoading =
    Boolean(queryBrainId) &&
    (pendingSourcesQuery.isPending || runningSourcesQuery.isPending);
  const inProgressError =
    pendingSourcesQuery.isError || runningSourcesQuery.isError
      ? "Could not load active processing."
      : null;

  const recentLoading = Boolean(queryBrainId) && recentSourcesQuery.isPending;
  const recentError = recentSourcesQuery.isError
    ? "Could not load recent sources."
    : null;

  if (
    workspace.state.status === "loading-organizations" ||
    workspace.state.status === "loading-brains"
  ) {
    return (
      <PageContainer
        variant="standard"
        className="section-stack py-[var(--page-padding-y)]"
      >
        <PageHeader
          title="Workspace"
          description="What needs attention, what is running, and what you can do next."
        />
        <div
          className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3"
          aria-busy="true"
          aria-label="Loading workspace context"
        >
          <div className="h-4 w-48 animate-pulse rounded bg-muted" />
          <div className="mt-2 h-3 w-64 animate-pulse rounded bg-muted/70" />
        </div>
        <DashboardSectionSkeleton />
      </PageContainer>
    );
  }

  if (workspace.state.status === "organizations-error") {
    return (
      <PageContainer
        variant="standard"
        className="section-stack py-[var(--page-padding-y)]"
      >
        <PageHeader
          title="Workspace"
          description="What needs attention, what is running, and what you can do next."
        />
        <DashboardSectionError
          message="Could not load organizations for this account."
          onRetry={workspace.retryOrganizations}
        />
      </PageContainer>
    );
  }

  if (workspace.state.status === "no-organizations") {
    return (
      <PageContainer
        variant="standard"
        className="section-stack py-[var(--page-padding-y)]"
      >
        <PageHeader
          title="Workspace"
          description="What needs attention, what is running, and what you can do next."
        />
        <DashboardEmptyState
          title="No workspace available"
          description="This account does not have access to an organization yet. Create one through your onboarding flow, or ask an administrator to grant access."
        />
      </PageContainer>
    );
  }

  if (workspace.state.status === "brains-error") {
    return (
      <PageContainer
        variant="standard"
        className="section-stack py-[var(--page-padding-y)]"
      >
        <PageHeader
          title="Workspace"
          description="What needs attention, what is running, and what you can do next."
        />
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3">
          <p className="text-[length:var(--text-label)] text-text-secondary">
            <span className="font-medium text-text-primary">
              {workspace.state.organization.name}
            </span>
          </p>
        </div>
        <DashboardSectionError
          message="Could not load Brains for this organization."
          onRetry={workspace.retryBrains}
        />
      </PageContainer>
    );
  }

  if (workspace.state.status === "no-brains") {
    return (
      <PageContainer
        variant="standard"
        className="section-stack py-[var(--page-padding-y)]"
      >
        <PageHeader
          title="Workspace"
          description="What needs attention, what is running, and what you can do next."
        />
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3">
          <p className="text-[length:var(--text-label)] text-text-secondary">
            <span className="font-medium text-text-primary">
              {workspace.state.organization.name}
            </span>
          </p>
        </div>
        <DashboardEmptyState
          title="No active Brains"
          description="This organization has no accessible active Brains. Archived Brains are not shown in navigation. Operational dashboard data requires a Brain."
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      variant="standard"
      className="section-stack py-[var(--page-padding-y)]"
    >
      <PageHeader
        title="Workspace"
        description="What needs attention, what is running, and what you can do next."
      />

      <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3">
        <p className="text-[length:var(--text-label)] text-text-secondary">
          <span className="font-medium text-text-primary">
            {orgLabel ?? workspace.state.organization.name}
          </span>
          {focusBrain ? (
            <>
              {" · "}
              Focused Brain:{" "}
              <span className="font-medium text-text-primary">
                {focusBrain.name}
              </span>
            </>
          ) : null}
        </p>
        <p className="mt-1 text-[length:var(--text-caption)] text-text-muted">
          Organization is the primary workspace context. The focused Brain
          scopes operational lists below.
        </p>
      </div>

      <DashboardSection
        id="dashboard-attention"
        title="Attention"
        description="Work that needs a human decision or recovery."
        count={queryBrainId ? attentionItems.length : undefined}
      >
        {attentionLoading ? (
          <DashboardSectionSkeleton />
        ) : attentionError && attentionItems.length === 0 ? (
          <DashboardSectionError
            message={attentionError}
            onRetry={() => {
              void proposalsQuery.refetch();
              void failedSourcesQuery.refetch();
            }}
          />
        ) : attentionItems.length === 0 ? (
          <DashboardEmptyState
            title="Nothing needs attention"
            description="There are no proposals waiting for review and no failed processing runs in this Brain."
          />
        ) : (
          <ul className="space-y-2">
            {attentionItems.map((item) => (
              <AttentionItem
                key={`${item.kind}-${item.id}`}
                item={item}
                brainId={queryBrainId!}
              />
            ))}
          </ul>
        )}
      </DashboardSection>

      <div className="grid gap-[var(--section-gap)] lg:grid-cols-2">
        <DashboardSection
          id="dashboard-in-progress"
          title="In progress"
          description="Sources currently queued or processing."
          count={queryBrainId ? inProgressItems.length : undefined}
          actions={
            queryBrainId ? (
              <Button asChild variant="ghost" size="sm">
                <Link
                  to="/brains/$brainId/processing"
                  params={{ brainId: queryBrainId }}
                >
                  View all runs
                </Link>
              </Button>
            ) : undefined
          }
        >
          {inProgressLoading ? (
            <DashboardSectionSkeleton rows={2} />
          ) : inProgressError && inProgressItems.length === 0 ? (
            <DashboardSectionError
              message={inProgressError}
              onRetry={() => {
                void pendingSourcesQuery.refetch();
                void runningSourcesQuery.refetch();
              }}
            />
          ) : inProgressItems.length === 0 ? (
            <DashboardEmptyState
              title="Nothing is being processed"
              description="Nothing is being processed right now."
            />
          ) : (
            <ul className="space-y-2">
              {inProgressItems.map((item) => (
                <ProcessingStatusRow
                  key={item.id}
                  item={item}
                  brainId={queryBrainId!}
                />
              ))}
            </ul>
          )}
        </DashboardSection>

        <DashboardSection
          id="dashboard-recent-sources"
          title="Recent sources"
          description="Newest sources in the focused Brain. Not a full activity feed."
        >
          {recentLoading ? (
            <DashboardSectionSkeleton rows={2} />
          ) : recentError ? (
            <DashboardSectionError
              message={recentError}
              onRetry={() => {
                void recentSourcesQuery.refetch();
              }}
            />
          ) : recentItems.length === 0 ? (
            <DashboardEmptyState
              title="No sources yet"
              description="This Brain has no Sources yet."
              action={
                queryBrainId
                  ? {
                      label: "Open Sources",
                      onClick: () => {
                        void navigate({
                          to: "/brains/$brainId/sources",
                          params: { brainId: queryBrainId },
                        });
                      },
                    }
                  : undefined
              }
            />
          ) : (
            <ul className="space-y-2">
              {recentItems.map((item) => (
                <RecentSourceItem
                  key={item.id}
                  item={item}
                  brainId={queryBrainId!}
                />
              ))}
            </ul>
          )}
        </DashboardSection>
      </div>

      <DashboardSection
        id="dashboard-quick-actions"
        title="Quick actions"
        description="Navigate to work that already has a route."
      >
        {queryBrainId ? (
          <QuickActions brainId={queryBrainId} />
        ) : (
          <DashboardEmptyState
            title="No Brain selected"
            description="Quick actions appear once a Brain is available."
          />
        )}
      </DashboardSection>

      {attentionError && attentionItems.length > 0 ? (
        <p
          className="text-[length:var(--text-caption)] text-text-muted"
          role="status"
        >
          Part of Attention could not be refreshed.{" "}
          <Button
            type="button"
            variant="link"
            className="h-auto p-0"
            onClick={() => {
              void proposalsQuery.refetch();
              void failedSourcesQuery.refetch();
            }}
          >
            Retry
          </Button>
        </p>
      ) : null}
    </PageContainer>
  );
}
