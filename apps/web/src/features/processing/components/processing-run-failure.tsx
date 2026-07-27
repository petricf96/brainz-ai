import { Link } from "@tanstack/react-router";
import type { BrainProcessingRunDetail } from "@brainz/contracts";
import {
  processingFailureSummary,
  processingStatusLabel,
} from "@/features/processing/model/processing-presentation";

type ProcessingRunFailureProps = {
  brainId: string;
  run: BrainProcessingRunDetail;
};

export function ProcessingRunFailure({ brainId, run }: ProcessingRunFailureProps) {
  if (run.status !== "FAILED" && run.status !== "CANCELLED") {
    return null;
  }

  const summary =
    processingFailureSummary(run) ??
    "The processing run ended before trusted knowledge proposals were created. Review the Source and retry when appropriate.";

  return (
    <section
      aria-labelledby="processing-run-failure-heading"
      className="rounded-[var(--radius-md)] border border-destructive/30 bg-surface p-4"
    >
      <h2
        id="processing-run-failure-heading"
        className="text-[length:var(--text-label)] font-medium text-text-primary"
      >
        Processing failed
      </h2>
      <p className="mt-2 text-[length:var(--text-label)] text-text-secondary">
        Status: {processingStatusLabel(run.status)}
      </p>
      {run.error?.code ? (
        <p className="mt-1 text-[length:var(--text-caption)] text-text-muted">
          Error code: <span className="font-mono">{run.error.code}</span>
        </p>
      ) : null}
      <p className="mt-2 text-[length:var(--text-label)] text-destructive">{summary}</p>
      <Link
        to="/brains/$brainId/sources/$sourceId"
        params={{ brainId, sourceId: run.source.id }}
        className="mt-3 inline-block text-[length:var(--text-label)] text-text-secondary underline-offset-2 hover:underline"
      >
        View Source
      </Link>
    </section>
  );
}
