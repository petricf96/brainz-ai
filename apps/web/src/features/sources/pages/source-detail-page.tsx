import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { BrainAccessRole } from "@brainz/contracts";
import { isApiError } from "@/api/errors/api-error";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import { useRetryProcessingRun } from "@/features/sources/api/sources-mutations";
import { sourceDetailQueryOptions } from "@/features/sources/api/sources-queries";
import { SourceContent } from "@/features/sources/components/source-content";
import { SourceProcessingHistory } from "@/features/sources/components/source-processing-history";
import {
  ProcessingStatusBadge,
  SourceStatusBadge,
  SourceTypeBadge,
} from "@/features/sources/components/source-status-badge";
import {
  canRetryProcessing,
  formatDuration,
  isActiveProcessingStatus,
  isProcessingRunRetryable,
  processingErrorLabel,
  processingTriggerLabel,
  sourceDisplayTitle,
} from "@/features/sources/model/source-presentation";
import { formatDateTime, formatRelativeTime } from "@/shared/lib/datetime";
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

type SourceDetailViewProps = {
  brainId: string;
  sourceId: string;
  accessRole: BrainAccessRole | null;
};

export function SourceDetailView({
  brainId,
  sourceId,
  accessRole,
}: SourceDetailViewProps) {
  const documentVisible = useDocumentVisible();
  const canRetry = canRetryProcessing(accessRole);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);

  const detailQuery = useQuery({
    ...sourceDetailQueryOptions(brainId, sourceId),
    refetchInterval: (query) => {
      const latest = query.state.data?.processing.latestRun;
      if (
        !documentVisible ||
        !latest ||
        !isActiveProcessingStatus(latest.status)
      ) {
        return false;
      }
      return ACTIVE_POLL_MS;
    },
  });

  const retry = useRetryProcessingRun(brainId, sourceId);

  if (detailQuery.isPending) {
    return (
      <PageContainer variant="wide" className="py-[var(--page-padding-y)]">
        <p role="status" className="text-text-secondary">
          Loading Source…
        </p>
      </PageContainer>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    const notFound =
      isApiError(detailQuery.error) && detailQuery.error.code === "NOT_FOUND";

    return (
      <PageContainer variant="wide" className="section-stack py-[var(--page-padding-y)]">
        <PageHeader
          title={notFound ? "Source unavailable" : "Could not load Source"}
          description={
            notFound
              ? "This Source could not be opened with your current access."
              : isApiError(detailQuery.error)
                ? detailQuery.error.message
                : "Something went wrong."
          }
          actions={
            <Button asChild variant="secondary">
              <Link to="/brains/$brainId/sources" params={{ brainId }}>
                Back to Sources
              </Link>
            </Button>
          }
        />
        {!notFound ? (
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

  const source = detailQuery.data;
  const latest = source.processing.latestRun;
  const title = sourceDisplayTitle(source.title);
  const created = formatRelativeTime(source.createdAt);
  const ended = latest?.completedAt ?? latest?.failedAt ?? null;
  const duration = latest
    ? formatDuration(latest.startedAt, ended)
    : null;
  const showRetry =
    canRetry && latest && isProcessingRunRetryable(latest);

  return (
    <PageContainer
      variant="wide"
      className="section-stack py-[var(--page-padding-y)]"
    >
      <nav aria-label="Breadcrumb" className="text-[length:var(--text-caption)] text-text-muted">
        <Link
          to="/brains/$brainId/sources"
          params={{ brainId }}
          className="hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Sources
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-text-secondary">{title}</span>
      </nav>

      <PageHeader
        title={title}
        description="Source detail, latest processing, and run history."
        actions={
          showRetry ? (
            <Button
              type="button"
              variant="outline"
              disabled={retry.isPending}
              onClick={() => {
                if (!latest) {
                  return;
                }
                setRetryMessage(null);
                retry.mutate(latest.id, {
                  onSuccess: () => {
                    setRetryMessage("Retry queued.");
                  },
                  onError: (error) => {
                    if (isApiError(error)) {
                      setRetryMessage(
                        processingErrorLabel(
                          error.backendCode,
                          error.message,
                        ),
                      );
                      void detailQuery.refetch();
                      return;
                    }
                    setRetryMessage("Could not retry processing.");
                  },
                });
              }}
            >
              {retry.isPending ? "Retrying…" : "Retry processing"}
            </Button>
          ) : null
        }
      />

      {retryMessage ? (
        <p role="status" className="text-[length:var(--text-caption)] text-text-secondary">
          {retryMessage}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <SourceTypeBadge type={source.type} />
        <SourceStatusBadge status={source.status} />
        <ProcessingStatusBadge status={latest?.status ?? null} />
      </div>

      <dl className="grid gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Submitted
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            <time dateTime={source.createdAt} title={created.absolute}>
              {created.label}
            </time>
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Latest trigger
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {processingTriggerLabel(latest?.trigger)}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Attempt
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {latest?.attemptNumber ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Started
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {latest?.startedAt
              ? formatDateTime(latest.startedAt)
              : "Not started"}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Completed
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {ended ? formatDateTime(ended) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Duration
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {duration ?? "—"}
          </dd>
        </div>
      </dl>

      {latest?.errorCode ? (
        <p className="text-[length:var(--text-label)] text-destructive">
          {processingErrorLabel(latest.errorCode)}
        </p>
      ) : null}

      <section
        aria-labelledby="source-proposals-heading"
        className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
      >
        <h2
          id="source-proposals-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Proposals from this Source
        </h2>
        <ul className="mt-2 grid gap-2 text-[length:var(--text-label)] text-text-secondary sm:grid-cols-2 lg:grid-cols-4">
          <li>Total: {source.processing.proposalCount}</li>
          <li>Pending review: {source.processing.pendingProposalCount}</li>
          <li>Approved: {source.processing.approvedProposalCount}</li>
          <li>Rejected: {source.processing.rejectedProposalCount}</li>
        </ul>
        <p className="mt-2 text-[length:var(--text-caption)] text-text-muted">
          Total processing runs: {source.processing.totalRuns}
        </p>
        <Button asChild variant="secondary" size="sm" className="mt-3">
          <Link
            to="/brains/$brainId/proposals"
            params={{ brainId }}
            search={{ sourceId }}
          >
            View proposals from this Source
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="mt-3 ml-2">
          <Link
            to="/brains/$brainId/processing"
            params={{ brainId }}
            search={{ sourceId }}
          >
            View processing history
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="mt-3 ml-2">
          <Link
            to="/brains/$brainId/memory"
            params={{ brainId }}
            search={{ sourceId }}
          >
            View trusted Memory from this Source
          </Link>
        </Button>
      </section>

      <SourceContent content={source.content} />

      <SourceProcessingHistory brainId={brainId} sourceId={sourceId} />
    </PageContainer>
  );
}
