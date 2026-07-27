import type { BrainProcessingRunDetail } from "@brainz/contracts";
import {
  formatDateTime,
  processingTimelineSteps,
} from "@/features/processing/model/processing-presentation";
import { cn } from "@/shared/lib/utils";

type ProcessingRunTimelineProps = {
  run: BrainProcessingRunDetail;
};

function stepMarker(state: "complete" | "current" | "pending" | "failed"): string {
  switch (state) {
    case "complete":
      return "✓";
    case "current":
      return "…";
    case "failed":
      return "!";
    default:
      return "—";
  }
}

export function ProcessingRunTimeline({ run }: ProcessingRunTimelineProps) {
  const steps = processingTimelineSteps(run);

  return (
    <section
      aria-labelledby="processing-run-timeline-heading"
      className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
    >
      <h2
        id="processing-run-timeline-heading"
        className="text-[length:var(--text-label)] font-medium text-text-primary"
      >
        Lifecycle
      </h2>
      <ol className="mt-3 space-y-3">
        {steps.map((step) => (
          <li
            key={step.key}
            className="flex items-start gap-3 text-[length:var(--text-label)]"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border text-[length:var(--text-caption)]",
                step.state === "complete" && "border-border text-text-primary",
                step.state === "current" && "border-border text-text-primary",
                step.state === "pending" && "border-border text-text-muted",
                step.state === "failed" && "border-destructive text-destructive",
              )}
            >
              {stepMarker(step.state)}
            </span>
            <div className="min-w-0">
              <p className="font-medium text-text-primary">
                {step.label}
                <span className="sr-only">
                  {step.state === "complete"
                    ? " completed"
                    : step.state === "current"
                      ? " in progress"
                      : step.state === "failed"
                        ? " failed"
                        : " waiting"}
                </span>
              </p>
              <p className="text-[length:var(--text-caption)] text-text-secondary">
                {step.value ? (
                  <time dateTime={step.value}>{formatDateTime(step.value)}</time>
                ) : step.state === "current" ? (
                  "In progress"
                ) : (
                  "Waiting"
                )}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
