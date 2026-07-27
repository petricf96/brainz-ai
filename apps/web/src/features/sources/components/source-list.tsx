import { useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { SourceListItem } from "@brainz/contracts";
import { retryProcessingRunRequest } from "@/api/knowledge/sources-api";
import { isApiError } from "@/api/errors/api-error";
import { sourcesInfiniteQueryOptions } from "@/features/sources/api/sources-queries";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";
import { processingQueryKeys } from "@/features/processing/api/processing-query-keys";
import {
  SourceListCard,
  SourceListRow,
} from "@/features/sources/components/source-list-row";
import { SourceFilters } from "@/features/sources/components/source-filters";
import {
  hasActiveSourceFilters,
  sourcesSearchToFilters,
  type SourcesSearchParams,
} from "@/features/sources/model/source-filters";
import {
  canRetryProcessing,
  canSubmitSource,
  processingErrorLabel,
} from "@/features/sources/model/source-presentation";
import { SourceSubmitDialog } from "@/features/sources/components/source-submit-dialog";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import { Button } from "@/ui/button";
import type { BrainAccessRole } from "@brainz/contracts";

type SourcesListViewProps = {
  brainId: string;
  accessRole: BrainAccessRole | null;
  search: SourcesSearchParams;
  onSearchChange: (next: SourcesSearchParams) => void;
};

export function SourcesListView({
  brainId,
  accessRole,
  search,
  onSearchChange,
}: SourcesListViewProps) {
  const [submitOpen, setSubmitOpen] = useState(false);
  const [listRetryError, setListRetryError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const filters = sourcesSearchToFilters(search);
  const filtered = hasActiveSourceFilters(search);
  const canSubmit = canSubmitSource(accessRole);
  const canRetry = canRetryProcessing(accessRole);

  const listQuery = useInfiniteQuery(sourcesInfiniteQueryOptions(brainId, filters));

  const items = useMemo(() => {
    const pages = listQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const rows: SourceListItem[] = [];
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

  const retryMutation = useMutation({
    mutationFn: (item: SourceListItem) => {
      if (!item.processing.latestRunId) {
        throw new Error("Missing processing run");
      }
      return retryProcessingRunRequest(
        brainId,
        item.id,
        item.processing.latestRunId,
      );
    },
    onSuccess: async () => {
      setListRetryError(null);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: sourcesQueryKeys.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: [...processingQueryKeys.lists(), brainId],
        }),
      ]);
    },
    onError: (error) => {
      if (isApiError(error)) {
        setListRetryError(
          processingErrorLabel(error.backendCode, error.message),
        );
        void queryClient.invalidateQueries({
          queryKey: sourcesQueryKeys.lists(),
        });
        return;
      }
      setListRetryError("Could not retry processing.");
    },
  });

  return (
    <PageContainer variant="wide" className="section-stack py-[var(--page-padding-y)]">
      <PageHeader
        title="Sources"
        description="Plain-text knowledge submitted to this Brain, with latest processing state."
        actions={
          canSubmit ? (
            <Button type="button" onClick={() => setSubmitOpen(true)}>
              Add Source
            </Button>
          ) : (
            <p className="text-[length:var(--text-caption)] text-text-muted">
              Read-only access
            </p>
          )
        }
      />

      <SourceFilters
        value={search}
        onChange={onSearchChange}
        onReset={() => onSearchChange({})}
      />

      {listRetryError ? (
        <p role="status" className="text-[length:var(--text-caption)] text-destructive">
          {listRetryError}
        </p>
      ) : null}

      {listQuery.isPending ? (
        <SourcesListSkeleton />
      ) : listQuery.isError && items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5">
          <p className="text-[length:var(--text-label)] font-medium text-text-primary">
            Could not load Sources
          </p>
          <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
            {isApiError(listQuery.error)
              ? listQuery.error.message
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
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5">
          <p className="text-[length:var(--text-label)] font-medium text-text-primary">
            {filtered ? "No matching Sources" : "No Sources yet"}
          </p>
          <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
            {filtered
              ? "No Sources match the current filters."
              : "This Brain has no submitted Sources yet."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {filtered ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onSearchChange({})}
              >
                Reset filters
              </Button>
            ) : null}
            {!filtered && canSubmit ? (
              <Button type="button" size="sm" onClick={() => setSubmitOpen(true)}>
                Add Source
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-[var(--radius-md)] border border-border md:block">
            <table className="w-full min-w-[40rem] border-collapse text-left">
              <caption className="sr-only">Sources in this Brain</caption>
              <thead className="border-b border-border bg-surface">
                <tr>
                  <th scope="col" className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted">
                    Source
                  </th>
                  <th scope="col" className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted sm:table-cell">
                    Type
                  </th>
                  <th scope="col" className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted">
                    Processing
                  </th>
                  <th scope="col" className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted md:table-cell">
                    Proposals
                  </th>
                  <th scope="col" className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted lg:table-cell">
                    Submitted
                  </th>
                  <th scope="col" className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <SourceListRow
                    key={item.id}
                    brainId={brainId}
                    item={item}
                    canRetry={canRetry}
                    retryPendingId={
                      retryMutation.isPending
                        ? (retryMutation.variables?.processing.latestRunId ??
                          null)
                        : null
                    }
                    onRetry={(row) => {
                      setListRetryError(null);
                      retryMutation.mutate(row);
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-2 md:hidden">
            {items.map((item) => (
              <SourceListCard
                key={item.id}
                brainId={brainId}
                item={item}
                canRetry={canRetry}
                retryPendingId={
                  retryMutation.isPending
                    ? (retryMutation.variables?.processing.latestRunId ?? null)
                    : null
                }
                onRetry={(row) => {
                  setListRetryError(null);
                  retryMutation.mutate(row);
                }}
              />
            ))}
          </ul>

          <div className="flex flex-col items-start gap-2">
            {listQuery.isFetchingNextPage ? (
              <p className="text-[length:var(--text-caption)] text-text-muted" role="status">
                Loading more…
              </p>
            ) : null}
            {listQuery.isFetchNextPageError ? (
              <div className="flex items-center gap-2">
                <p className="text-[length:var(--text-caption)] text-destructive">
                  Could not load more Sources.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void listQuery.fetchNextPage()}
                >
                  Retry Load More
                </Button>
              </div>
            ) : null}
            {listQuery.hasNextPage && !listQuery.isFetchNextPageError ? (
              <Button
                type="button"
                variant="secondary"
                disabled={listQuery.isFetchingNextPage}
                onClick={() => void listQuery.fetchNextPage()}
              >
                Load more
              </Button>
            ) : null}
          </div>
        </>
      )}

      {canSubmit ? (
        <SourceSubmitDialog
          brainId={brainId}
          open={submitOpen}
          onOpenChange={setSubmitOpen}
        />
      ) : null}
    </PageContainer>
  );
}

function SourcesListSkeleton() {
  return (
    <div
      className="space-y-2"
      aria-busy="true"
      aria-label="Loading Sources"
      data-testid="sources-list-skeleton"
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="h-16 animate-pulse rounded-[var(--radius-md)] bg-muted"
        />
      ))}
    </div>
  );
}
