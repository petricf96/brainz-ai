import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { KnowledgeProposalListItem, BrainAccessRole } from "@brainz/contracts";
import { isApiError } from "@/api/errors/api-error";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import { proposalsInfiniteQueryOptions } from "@/features/proposals/api/proposals-queries";
import { ProposalFilters } from "@/features/proposals/components/proposal-filters";
import {
  ProposalListCard,
  ProposalListRow,
} from "@/features/proposals/components/proposal-list-row";
import {
  hasActiveProposalFilters,
  isDefaultPendingQueue,
  proposalsSearchToFilters,
  type ProposalsSearchParams,
} from "@/features/proposals/model/proposal-filters";
import { canReviewKnowledgeProposal } from "@/features/proposals/model/proposal-permissions";
import { Button } from "@/ui/button";

type ProposalsListViewProps = {
  brainId: string;
  accessRole: BrainAccessRole | null;
  search: ProposalsSearchParams;
  onSearchChange: (next: ProposalsSearchParams) => void;
};

export function ProposalsListView({
  brainId,
  accessRole,
  search,
  onSearchChange,
}: ProposalsListViewProps) {
  const filters = proposalsSearchToFilters(search);
  const filtered = hasActiveProposalFilters(search);
  const defaultPending = isDefaultPendingQueue(search);
  const canReview = canReviewKnowledgeProposal(accessRole);

  const listQuery = useInfiniteQuery(
    proposalsInfiniteQueryOptions(brainId, filters),
  );

  const items = useMemo(() => {
    const pages = listQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const rows: KnowledgeProposalListItem[] = [];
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

  return (
    <PageContainer
      variant="wide"
      className="section-stack py-[var(--page-padding-y)]"
    >
      <PageHeader
        title="Knowledge Proposals"
        description="Review AI-generated knowledge before it becomes trusted Brain memory."
        actions={
          canReview ? null : (
            <p className="text-[length:var(--text-caption)] text-text-muted">
              Read-only access
            </p>
          )
        }
      />

      <ProposalFilters
        value={search}
        onChange={onSearchChange}
        onReset={() => onSearchChange({})}
      />

      {listQuery.isPending ? (
        <ProposalsListSkeleton />
      ) : listQuery.isError && items.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-5">
          <p className="text-[length:var(--text-label)] font-medium text-text-primary">
            Could not load proposals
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
            {defaultPending
              ? "No proposals currently require review."
              : "No matching proposals"}
          </p>
          <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
            {defaultPending
              ? "When Sources finish processing, proposed knowledge will appear here for human decision."
              : "No proposals match the current filters."}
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
            ) : (
              <Button asChild variant="secondary" size="sm">
                <Link to="/brains/$brainId/sources" params={{ brainId }}>
                  View Sources
                </Link>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-[var(--radius-md)] border border-border md:block">
            <table className="w-full min-w-[40rem] border-collapse text-left">
              <caption className="sr-only">
                Knowledge proposals in this Brain
              </caption>
              <thead className="border-b border-border bg-surface">
                <tr>
                  <th
                    scope="col"
                    className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted"
                  >
                    Proposal
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted sm:table-cell"
                  >
                    Type
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted md:table-cell"
                  >
                    Source
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted lg:table-cell"
                  >
                    Processing
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted lg:table-cell"
                  >
                    Created
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-[length:var(--text-caption)] font-medium text-text-muted"
                  >
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <ProposalListRow
                    key={item.id}
                    brainId={brainId}
                    item={item}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-2 md:hidden">
            {items.map((item) => (
              <ProposalListCard
                key={item.id}
                brainId={brainId}
                item={item}
              />
            ))}
          </ul>

          <div className="flex flex-col items-start gap-2">
            {listQuery.isFetchingNextPage ? (
              <p
                className="text-[length:var(--text-caption)] text-text-muted"
                role="status"
              >
                Loading more…
              </p>
            ) : null}
            {listQuery.isFetchNextPageError ? (
              <div className="flex items-center gap-2">
                <p className="text-[length:var(--text-caption)] text-destructive">
                  Could not load more proposals.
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
    </PageContainer>
  );
}

function ProposalsListSkeleton() {
  return (
    <div
      className="space-y-2"
      aria-busy="true"
      aria-label="Loading proposals"
      data-testid="proposals-list-skeleton"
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
