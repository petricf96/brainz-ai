import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { isApiError } from "@/api/errors/api-error";
import { PageContainer } from "@/app/layout/page-container";
import { PageHeader } from "@/app/layout/page-header";
import { memoryDetailQueryOptions } from "@/features/memories/api/memories-queries";
import { MemoryContent } from "@/features/memories/components/memory-content";
import { MemoryProvenance } from "@/features/memories/components/memory-provenance";
import { MemoryStatusBadge } from "@/features/memories/components/memory-status";
import { mapMemoryError } from "@/features/memories/model/memory-errors";
import {
  memoryDisplayTitle,
  memoryTypeLabel,
} from "@/features/memories/model/memory-presentation";
import { formatRelativeTime } from "@/shared/lib/datetime";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";

type MemoryDetailViewProps = {
  brainId: string;
  memoryId: string;
};

export function MemoryDetailView({
  brainId,
  memoryId,
}: MemoryDetailViewProps) {
  const detailQuery = useQuery(memoryDetailQueryOptions(brainId, memoryId));

  if (detailQuery.isPending) {
    return (
      <PageContainer variant="wide" className="py-[var(--page-padding-y)]">
        <p role="status" className="text-text-secondary">
          Loading Memory…
        </p>
      </PageContainer>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    const notFound =
      isApiError(detailQuery.error) && detailQuery.error.code === "NOT_FOUND";

    return (
      <PageContainer
        variant="wide"
        className="section-stack py-[var(--page-padding-y)]"
      >
        <PageHeader
          title={notFound ? "Memory unavailable" : "Could not load Memory"}
          description={
            notFound
              ? "This Memory could not be opened with your current access."
              : mapMemoryError(detailQuery.error)
          }
          actions={
            <Button asChild variant="secondary">
              <Link to="/brains/$brainId/memory" params={{ brainId }}>
                Back to Memory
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

  const memory = detailQuery.data;
  const title = memoryDisplayTitle(memory.title, memory.type);
  const created = formatRelativeTime(memory.createdAt);
  const isArchived = memory.status === "ARCHIVED";

  return (
    <PageContainer
      variant="wide"
      className="section-stack py-[var(--page-padding-y)]"
    >
      <nav
        aria-label="Breadcrumb"
        className="text-[length:var(--text-caption)] text-text-muted"
      >
        <Link
          to="/brains/$brainId/memory"
          params={{ brainId }}
          className="hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Memory
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-text-secondary">Memory detail</span>
      </nav>

      <PageHeader
        title={title}
        description="Trusted knowledge that passed human review for this Brain."
        actions={
          <Button asChild variant="secondary">
            <Link to="/brains/$brainId/memory" params={{ brainId }}>
              Back to Memory
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <MemoryStatusBadge status={memory.status} />
        <Badge tone="neutral">{memoryTypeLabel(memory.type)}</Badge>
        <span className="text-[length:var(--text-caption)] text-text-muted">
          Trusted Memory
        </span>
        <time
          dateTime={memory.createdAt}
          title={created.absolute}
          className="text-[length:var(--text-caption)] text-text-muted"
        >
          Created {created.label}
        </time>
      </div>

      <div
        role="status"
        className="rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3"
      >
        {isArchived ? (
          <p className="text-[length:var(--text-label)] text-text-secondary">
            This Memory is archived. It is retained for historical context and
            is not part of active Brain memory.
          </p>
        ) : (
          <p className="text-[length:var(--text-label)] text-text-secondary">
            This entry is part of the Brain’s current trusted memory.
          </p>
        )}
      </div>

      <MemoryContent content={memory.content} />

      <MemoryProvenance brainId={brainId} memory={memory} />
    </PageContainer>
  );
}
