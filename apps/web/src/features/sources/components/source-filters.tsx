import type {
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";
import type { SourcesSearchParams } from "@/features/sources/model/source-filters";
import { Button } from "@/ui/button";
import { Label } from "@/ui/label";
import { cn } from "@/shared/lib/utils";

type SourceFiltersProps = {
  value: SourcesSearchParams;
  onChange: (next: SourcesSearchParams) => void;
  onReset: () => void;
  className?: string;
};

const selectClass =
  "min-h-10 w-full rounded-[var(--radius)] border border-input bg-background px-3 text-[length:var(--text-label)] text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SourceFilters({
  value,
  onChange,
  onReset,
  className,
}: SourceFiltersProps) {
  const hasFilters = Boolean(
    value.status || value.type || value.processingStatus,
  );

  return (
    <div
      className={cn(
        "grid gap-3 rounded-[var(--radius-md)] border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="source-filter-processing">Processing</Label>
        <select
          id="source-filter-processing"
          className={selectClass}
          value={value.processingStatus ?? ""}
          onChange={(event) => {
            const next = event.target.value as SourceProcessingStatusFilter | "";
            onChange({
              ...value,
              processingStatus: next || undefined,
            });
          }}
        >
          <option value="">Any</option>
          <option value="PENDING">Pending</option>
          <option value="RUNNING">Running</option>
          <option value="SUCCEEDED">Succeeded</option>
          <option value="FAILED">Failed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="NOT_PROCESSED">Not processed</option>
        </select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="source-filter-type">Type</Label>
        <select
          id="source-filter-type"
          className={selectClass}
          value={value.type ?? ""}
          onChange={(event) => {
            const next = event.target.value as SourceType | "";
            onChange({
              ...value,
              type: next || undefined,
            });
          }}
        >
          <option value="">Any</option>
          <option value="PLAIN_TEXT">Plain text</option>
        </select>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="source-filter-status">Source status</Label>
        <select
          id="source-filter-status"
          className={selectClass}
          value={value.status ?? ""}
          onChange={(event) => {
            const next = event.target.value as SourceStatus | "";
            onChange({
              ...value,
              status: next || undefined,
            });
          }}
        >
          <option value="">Active (default)</option>
          <option value="ACTIVE">Active</option>
          <option value="ARCHIVED">Archived</option>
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
    </div>
  );
}
