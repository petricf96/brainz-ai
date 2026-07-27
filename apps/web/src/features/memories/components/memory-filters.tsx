import type { MemoryStatus, MemoryType } from "@brainz/contracts";
import type { MemoriesSearchParams } from "@/features/memories/model/memory-filters";
import { hasActiveMemoryFilters } from "@/features/memories/model/memory-filters";
import { Button } from "@/ui/button";
import { Label } from "@/ui/label";
import { cn } from "@/shared/lib/utils";

type MemoryFiltersProps = {
  value: MemoriesSearchParams;
  onChange: (next: MemoriesSearchParams) => void;
  onReset: () => void;
  className?: string;
};

const selectClass =
  "min-h-10 w-full rounded-[var(--radius)] border border-input bg-background px-3 text-[length:var(--text-label)] text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function MemoryFilters({
  value,
  onChange,
  onReset,
  className,
}: MemoryFiltersProps) {
  const hasFilters = hasActiveMemoryFilters(value);

  return (
    <div
      className={cn(
        "grid gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="memory-filter-status">Status</Label>
        <select
          id="memory-filter-status"
          className={selectClass}
          value={value.status ?? "ACTIVE"}
          onChange={(event) => {
            const next = event.target.value as MemoryStatus;
            onChange({
              ...value,
              status: next === "ACTIVE" ? undefined : next,
            });
          }}
        >
          <option value="ACTIVE">Active (default)</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="memory-filter-type">Type</Label>
        <select
          id="memory-filter-type"
          className={selectClass}
          value={value.type ?? ""}
          onChange={(event) => {
            const next = event.target.value as MemoryType | "";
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
      {value.knowledgeProposalId ? (
        <p className="text-[length:var(--text-caption)] text-text-muted sm:col-span-2 lg:col-span-3">
          Filtered to Proposal{" "}
          <span className="font-mono text-text-secondary">
            {value.knowledgeProposalId}
          </span>
        </p>
      ) : null}
      {value.createdById ? (
        <p className="text-[length:var(--text-caption)] text-text-muted sm:col-span-2 lg:col-span-3">
          Filtered to creator{" "}
          <span className="font-mono text-text-secondary">
            {value.createdById}
          </span>
        </p>
      ) : null}
    </div>
  );
}
