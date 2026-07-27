import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProcessingRunStatus } from "@brainz/contracts";
import { isApiError } from "@/api/errors/api-error";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import {
  ACTIVE_POLL_MS,
  processingDetailQueryOptions,
} from "@/features/processing/api/processing-queries";
import { processingQueryKeys } from "@/features/processing/api/processing-query-keys";
import { ProcessingRunFailure } from "@/features/processing/components/processing-run-failure";
import { ProcessingRunOverview } from "@/features/processing/components/processing-run-overview";
import { ProcessingRunProposals } from "@/features/processing/components/processing-run-proposals";
import { ProcessingRunRetryDialog } from "@/features/processing/components/processing-run-retry-dialog";
import { ProcessingRunTimeline } from "@/features/processing/components/processing-run-timeline";
import { mapProcessingError } from "@/features/processing/model/processing-errors";
import {
  isActiveProcessingStatus,
  processingRunHeaderTitle,
  processingTriggerLabel,
  shortenSourceId,
} from "@/features/processing/model/processing-presentation";
import { proposalsQueryKeys } from "@/features/proposals/api/proposals-query-keys";
import { ProcessingStatusBadge } from "@/features/sources/components/source-status-badge";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";
import { Button } from "@/ui/button";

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

type ProcessingRunDetailViewProps = {
  brainId: string;
  processingRunId: string;
};

export function ProcessingRunDetailView({
  brainId,
  processingRunId,
}: ProcessingRunDetailViewProps) {
  const queryClient = useQueryClient();
  const documentVisible = useDocumentVisible();
  const previousStatusRef = useRef<ProcessingRunStatus | null>(null);
  const [, setDurationTick] = useState(0);

  const detailQuery = useQuery({
    ...processingDetailQueryOptions(brainId, processingRunId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!documentVisible || !status || !isActiveProcessingStatus(status)) {
        return false;
      }
      return ACTIVE_POLL_MS;
    },
  });

  const run = detailQuery.data;

  useEffect(() => {
    if (run?.status !== "RUNNING") {
      return;
    }
    const intervalId = window.setInterval(() => {
      setDurationTick((value) => value + 1);
    }, 1_000);
    return () => window.clearInterval(intervalId);
  }, [run?.status]);

  useEffect(() => {
    if (!run) {
      return;
    }

    const previous = previousStatusRef.current;
    if (
      previous &&
      isActiveProcessingStatus(previous) &&
      !isActiveProcessingStatus(run.status)
    ) {
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: [...processingQueryKeys.lists(), brainId],
        }),
        queryClient.invalidateQueries({
          queryKey: sourcesQueryKeys.detail(brainId, run.source.id),
        }),
        queryClient.invalidateQueries({
          queryKey: [
            ...sourcesQueryKeys.all,
            "processing-runs",
            brainId,
            run.source.id,
          ],
        }),
        queryClient.invalidateQueries({
          queryKey: [...proposalsQueryKeys.lists(), brainId],
        }),
      ]);
    }

    previousStatusRef.current = run.status;
  }, [brainId, queryClient, run]);

  if (detailQuery.isPending) {
    return (
      <PageContainer variant="wide" className="section-stack py-[var(--page-padding-y)]">
        <div className="h-8 w-48 animate-pulse rounded bg-surface" />
        <div className="h-40 animate-pulse rounded-[var(--radius-md)] border border-border bg-surface" />
        <div className="h-32 animate-pulse rounded-[var(--radius-md)] border border-border bg-surface" />
      </PageContainer>
    );
  }

  if (detailQuery.isError || !run) {
    const notFound =
      isApiError(detailQuery.error) && detailQuery.error.code === "NOT_FOUND";
    const archived =
      isApiError(detailQuery.error) && detailQuery.error.status === 409;

    return (
      <PageContainer variant="wide" className="section-stack py-[var(--page-padding-y)]">
        <PageHeader
          title={
            notFound
              ? "Processing run unavailable"
              : archived
                ? "Brain archived"
                : "Could not load processing run"
          }
          description={
            notFound
              ? "This processing run could not be opened with your current access."
              : archived
                ? "Operational processing data is unavailable while this Brain is archived."
                : mapProcessingError(detailQuery.error)
          }
          actions={
            <Button asChild variant="secondary">
              <Link to="/brains/$brainId/processing" params={{ brainId }}>
                Back to Processing
              </Link>
            </Button>
          }
        />
        {!notFound && !archived ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => void detailQuery.refetch()}
          >
            Retry
          </Button>
        ) : null}
      </PageContainer>
    );
  }

  const sourceTitle = processingRunHeaderTitle(run);

  return (
    <PageContainer variant="wide" className="section-stack py-[var(--page-padding-y)]">
      <nav
        aria-label="Breadcrumb"
        className="text-[length:var(--text-caption)] text-text-muted"
      >
        <Link
          to="/brains/$brainId/processing"
          params={{ brainId }}
          className="hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Processing
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-text-secondary">Processing run</span>
      </nav>

      <PageHeader
        title="Processing run"
        description={`${sourceTitle} · Attempt ${run.attemptNumber} · ${processingTriggerLabel(run.trigger)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ProcessingRunRetryDialog brainId={brainId} run={run} />
            <Button asChild variant="secondary">
              <Link
                to="/brains/$brainId/sources/$sourceId"
                params={{ brainId, sourceId: run.source.id }}
              >
                View Source
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ProcessingStatusBadge status={run.status} />
        <span className="text-[length:var(--text-caption)] font-mono text-text-muted">
          {shortenSourceId(run.id)}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <ProcessingRunOverview run={run} />
          <ProcessingRunProposals brainId={brainId} run={run} />
        </div>
        <div className="space-y-4">
          <ProcessingRunTimeline run={run} />
          <ProcessingRunFailure brainId={brainId} run={run} />
        </div>
      </div>
    </PageContainer>
  );
}
