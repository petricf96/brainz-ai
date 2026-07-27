import type {
  KnowledgeProposalStatus,
  KnowledgeProposalType,
} from "@brainz/contracts";
import type { ProposalsSearchParams } from "@/features/proposals/model/proposal-filters";
import { hasActiveProposalFilters } from "@/features/proposals/model/proposal-filters";
import { Button } from "@/ui/button";
import { Label } from "@/ui/label";
import { cn } from "@/shared/lib/utils";

type ProposalFiltersProps = {
  value: ProposalsSearchParams;
  onChange: (next: ProposalsSearchParams) => void;
  onReset: () => void;
  className?: string;
};

const selectClass =
  "min-h-10 w-full rounded-[var(--radius)] border border-input bg-background px-3 text-[length:var(--text-label)] text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function ProposalFilters({
  value,
  onChange,
  onReset,
  className,
}: ProposalFiltersProps) {
  const hasFilters = hasActiveProposalFilters(value);

  return (
    <div
      className={cn(
        "grid gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="proposal-filter-status">Status</Label>
        <select
          id="proposal-filter-status"
          className={selectClass}
          value={value.status ?? "PENDING_REVIEW"}
          onChange={(event) => {
            const next = event.target.value as KnowledgeProposalStatus;
            onChange({
              ...value,
              status: next === "PENDING_REVIEW" ? undefined : next,
            });
          }}
        >
          <option value="PENDING_REVIEW">Pending review (default)</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="proposal-filter-type">Type</Label>
        <select
          id="proposal-filter-type"
          className={selectClass}
          value={value.type ?? ""}
          onChange={(event) => {
            const next = event.target.value as KnowledgeProposalType | "";
            onChange({
              ...value,
              type: next || undefined,
            });
          }}
        >
          <option value="">Any</option>
          <option value="FACT">Fact</option>
          <option value="DECISION">Decision</option>
          <option value="PROCEDURE">Procedure</option>
        </select>
      </div>

      <div className="flex items-end">
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          disabled={!hasFilters}
          onClick={onReset}
        >
          Reset filters
        </Button>
      </div>

      {value.sourceId ? (
        <p className="text-[length:var(--text-caption)] text-text-muted sm:col-span-2 lg:col-span-3">
          Filtered to Source{" "}
          <span className="font-mono text-text-secondary">{value.sourceId}</span>
        </p>
      ) : null}
      {value.processingRunId ? (
        <p className="text-[length:var(--text-caption)] text-text-muted sm:col-span-2 lg:col-span-3">
          Filtered to Processing run{" "}
          <span className="font-mono text-text-secondary">
            {value.processingRunId}
          </span>
        </p>
      ) : null}
    </div>
  );
}
