import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { BrainProcessingRunSummary } from "@brainz/contracts";
import { isApiError } from "@/api/errors/api-error";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import {
  ACTIVE_POLL_MS,
  processingInfiniteQueryOptions,
} from "@/features/processing/api/processing-queries";
import { ProcessingEmptyState } from "@/features/processing/components/processing-empty-state";
import { ProcessingFilters } from "@/features/processing/components/processing-filters";
import {
  ProcessingListCard,
  ProcessingListRow,
} from "@/features/processing/components/processing-list-row";
import { mapProcessingError } from "@/features/processing/model/processing-errors";
import {
  hasActiveProcessingFilters,
  processingSearchToFilters,
  type ProcessingSearchParams,
} from "@/features/processing/model/processing-filters";
import {
  hasActiveRuns,
  visibleRunMetrics,
} from "@/features/processing/model/processing-presentation";
import { Button } from "@/ui/button";

type ProcessingListViewProps = {
  brainId: string;
  search: ProcessingSearchParams;
  onSearchChange: (next: ProcessingSearchParams) => void;
};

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

export function ProcessingListView({
  brainId,
  search,
  onSearchChange,
}: ProcessingListViewProps) {
  const documentVisible = useDocumentVisible();
  const filters = processingSearchToFilters(search);
  const filtered = hasActiveProcessingFilters(search);

  const listQuery = useInfiniteQuery({
    ...processingInfiniteQueryOptions(brainId, filters),
    refetchInterval: (query) => {
      if (!documentVisible) {
        return false;
      }

      const pages = query.state.data?.pages ?? [];
      const runs = pages.flatMap((page) => page.items);
      return hasActiveRuns(runs) ? ACTIVE_POLL_MS : false;
    },
  });

  const items = useMemo(() => {
    const pages = listQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const rows: BrainProcessingRunSummary[] = [];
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
  }, [listQuery.data]);

  const metrics = visibleRunMetrics(items);

  return (
    <PageContainer variant="wide" className="section-stack py-[var(--page-padding-y)]">
      <PageHeader
        title="Processing"
        description="Monitor AI processing runs for this Brain."
      />

      {items.length > 0 ? (
        <p className="text-[length:var(--text-caption)] text-text-muted">
          Showing {metrics.visible} run{metrics.visible === 1 ? "" : "s"}
          {metrics.running > 0
            ? ` · ${metrics.running} running`
            : ""}
          {metrics.failed > 0 ? ` · ${metrics.failed} failed` : ""}
        </p>
      ) : null}

      <ProcessingFilters
        value={search}
        onChange={onSearchChange}
        onReset={() => onSearchChange({})}
      />

      {search.sourceId ? (
        <p className="text-[length:var(--text-caption)] text-text-muted">
          Filtered to one Source.{" "}
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() =>
              onSearchChange({
                ...search,
                sourceId: undefined,
              })
            }
          >
            Clear Source filter
          </button>
        </p>
      ) : null}

      {listQuery.isPending ? (
        <ProcessingListSkeleton />
      ) : listQuery.isError && items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5">
          <p className="text-[length:var(--text-label)] font-medium text-text-primary">
            Could not load processing runs
          </p>
          <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
            {isApiError(listQuery.error)
              ? mapProcessingError(listQuery.error)
              : "Something went wrong. Try again."}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => void listQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <ProcessingEmptyState
          brainId={brainId}
          filtered={filtered}
          onResetFilters={() => onSearchChange({})}
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-[var(--radius-md)] border border-border md:block">
            <table className="w-full min-w-[48rem] border-collapse text-left">
              <caption className="sr-only">
                AI processing runs for this Brain
              </caption>
              <thead className="border-b border-border bg-surface">
                <tr>
                  <th
                    scope="col"
                    className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted"
                  >
                    Source
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted sm:table-cell"
                  >
                    Trigger
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted md:table-cell"
                  >
                    Attempt
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted lg:table-cell"
                  >
                    Provider / Model
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted md:table-cell"
                  >
                    Proposals
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted lg:table-cell"
                  >
                    Started
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted xl:table-cell"
                  >
                    Duration
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((run) => (
                  <ProcessingListRow key={run.id} brainId={brainId} run={run} />
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 md:hidden">
            {items.map((run) => (
              <ProcessingListCard key={run.id} brainId={brainId} run={run} />
            ))}
          </div>

          {listQuery.hasNextPage ? (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={listQuery.isFetchingNextPage}
                onClick={() => void listQuery.fetchNextPage()}
              >
                {listQuery.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            </div>
          ) : null}

          {listQuery.isFetchNextPageError ? (
            <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3">
              <p className="text-[length:var(--text-label)] text-text-secondary">
                Could not load more processing runs.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => void listQuery.fetchNextPage()}
              >
                Retry load more
              </Button>
            </div>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}

function ProcessingListSkeleton() {
  return (
    <>
      <div className="hidden rounded-[var(--radius-md)] border border-border md:block">
        <div className="h-12 animate-pulse border-b border-border bg-surface" />
        <div className="h-16 animate-pulse border-b border-border bg-surface-subtle" />
        <div className="h-16 animate-pulse border-b border-border bg-surface" />
        <div className="h-16 animate-pulse bg-surface-subtle" />
      </div>
      <div className="grid gap-3 md:hidden">
        <div className="h-40 animate-pulse rounded-[var(--radius-md)] border border-border bg-surface" />
        <div className="h-40 animate-pulse rounded-[var(--radius-md)] border border-border bg-surface" />
      </div>
    </>
  );
}
