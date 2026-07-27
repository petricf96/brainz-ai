import type { ProcessingSearchParams } from "@/features/processing/model/processing-filters";
import { processingStatusLabel, processingTriggerLabel } from "@/features/processing/model/processing-presentation";
import { Button } from "@/ui/button";

type ProcessingFiltersProps = {
  value: ProcessingSearchParams;
  onChange: (next: ProcessingSearchParams) => void;
  onReset: () => void;
};

const STATUS_OPTIONS = [
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
] as const;

const TRIGGER_OPTIONS = ["SOURCE_SUBMITTED", "MANUAL_RETRY"] as const;

export function ProcessingFilters({
  value,
  onChange,
  onReset,
}: ProcessingFiltersProps) {
  const active = Boolean(
    value.status || value.trigger || value.provider,
  );

  return (
    <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
      <label className="grid gap-1">
        <span className="text-[length:var(--text-caption)] text-text-muted">
          Status
        </span>
        <select
          className="rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1.5 text-[length:var(--text-label)] text-text-primary"
          value={value.status ?? ""}
          onChange={(event) =>
            onChange({
              ...value,
              status: event.target.value
                ? (event.target.value as ProcessingSearchParams["status"])
                : undefined,
            })
          }
        >
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {processingStatusLabel(status)}
            </option>
          ))}
        </select>
      </label>

      <label className="grid gap-1">
        <span className="text-[length:var(--text-caption)] text-text-muted">
          Trigger
        </span>
        <select
          className="rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1.5 text-[length:var(--text-label)] text-text-primary"
          value={value.trigger ?? ""}
          onChange={(event) =>
            onChange({
              ...value,
              trigger: event.target.value
                ? (event.target.value as ProcessingSearchParams["trigger"])
                : undefined,
            })
          }
        >
          <option value="">All triggers</option>
          {TRIGGER_OPTIONS.map((trigger) => (
            <option key={trigger} value={trigger}>
              {processingTriggerLabel(trigger)}
            </option>
          ))}
        </select>
      </label>

      {active ? (
        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          Reset filters
        </Button>
      ) : null}
    </div>
  );
}
