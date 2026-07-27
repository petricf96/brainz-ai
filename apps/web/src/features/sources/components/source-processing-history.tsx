import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { sourceProcessingRunsInfiniteQueryOptions } from "@/features/sources/api/sources-queries";
import {
  formatDuration,
  processingErrorLabel,
  processingStatusLabel,
  processingTriggerLabel,
} from "@/features/sources/model/source-presentation";
import { ProcessingStatusBadge } from "@/features/sources/components/source-status-badge";
import { formatDateTime, formatRelativeTime } from "@/shared/lib/datetime";
import { Button } from "@/ui/button";
import { isApiError } from "@/api/errors/api-error";

type SourceProcessingHistoryProps = {
  brainId: string;
  sourceId: string;
};

export function SourceProcessingHistory({
  brainId,
  sourceId,
}: SourceProcessingHistoryProps) {
  const historyQuery = useInfiniteQuery(
    sourceProcessingRunsInfiniteQueryOptions(brainId, sourceId),
  );

  const items = useMemo(() => {
    const pages = historyQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const rows = [];
    for (const page of pages) {
      for (const item of page.items) {
        if (seen.has(item.id)) {
          continue;
        }
        seen.add(item.id);
        rows.push(item);
      }
    }
    return rows;
  }, [historyQuery.data]);

  return (
    <section aria-labelledby="source-history-heading" className="space-y-3">
      <h2
        id="source-history-heading"
        className="text-[length:var(--text-label)] font-medium text-text-primary"
      >
        Processing history
      </h2>

      {historyQuery.isPending ? (
        <p className="text-[length:var(--text-label)] text-text-muted" role="status">
          Loading history…
        </p>
      ) : historyQuery.isError && items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3">
          <p className="text-[length:var(--text-label)] text-text-secondary">
            {isApiError(historyQuery.error)
              ? historyQuery.error.message
              : "Could not load processing history."}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => void historyQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-[length:var(--text-label)] text-text-secondary">
          No processing runs yet.
        </p>
      ) : (
        <ol className="space-y-2">
          {items.map((run) => {
            const created = formatRelativeTime(run.createdAt);
            const ended = run.completedAt ?? run.failedAt;
            const duration = formatDuration(run.startedAt, ended);

            return (
              <li
                key={run.id}
                className="rounded-[var(--radius-md)] border border-border bg-surface px-3 py-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <ProcessingStatusBadge status={run.status} />
                  <span className="text-[length:var(--text-caption)] text-text-muted">
                    Attempt {run.attemptNumber}
                  </span>
                  <span className="text-[length:var(--text-caption)] text-text-muted">
                    {processingTriggerLabel(run.trigger)}
                  </span>
                </div>
                <dl className="mt-2 grid gap-1 text-[length:var(--text-caption)] text-text-secondary sm:grid-cols-2">
                  <div>
                    <dt className="text-text-muted">Created</dt>
                    <dd>
                      <time dateTime={run.createdAt} title={created.absolute}>
                        {created.label}
                      </time>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Started</dt>
                    <dd>
                      {run.startedAt ? (
                        <time dateTime={run.startedAt}>
                          {formatDateTime(run.startedAt)}
                        </time>
                      ) : (
                        "Not started"
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Completed</dt>
                    <dd>
                      {ended ? (
                        <time dateTime={ended}>{formatDateTime(ended)}</time>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Duration</dt>
                    <dd>{duration ?? "—"}</dd>
                  </div>
                </dl>
                {run.error?.code ? (
                  <p className="mt-2 text-[length:var(--text-caption)] text-destructive">
                    {processingErrorLabel(run.error.code)}
                    <span className="sr-only"> ({run.error.code})</span>
                  </p>
                ) : null}
                <p className="mt-1 text-[length:var(--text-caption)] text-text-muted">
                  Status: {processingStatusLabel(run.status)}. Proposals from
                  this run: {run.proposalCount}.
                </p>
                <Link
                  to="/brains/$brainId/processing/$processingRunId"
                  params={{ brainId, processingRunId: run.id }}
                  className="mt-2 inline-block text-[length:var(--text-label)] text-text-primary underline-offset-2 hover:underline"
                >
                  Open run
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      {historyQuery.hasNextPage ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={historyQuery.isFetchingNextPage}
          onClick={() => void historyQuery.fetchNextPage()}
        >
          {historyQuery.isFetchingNextPage ? "Loading…" : "Load more history"}
        </Button>
      ) : null}
      {historyQuery.isFetchNextPageError ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void historyQuery.fetchNextPage()}
        >
          Retry Load More
        </Button>
      ) : null}
    </section>
  );
}
