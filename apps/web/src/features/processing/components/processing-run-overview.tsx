import type { BrainProcessingRunDetail } from "@brainz/contracts";
import {
  formatDateTime,
  processingRunDetailDuration,
  processingRunFinishedAt,
  processingRunHeaderTitle,
  processingTriggerLabel,
  providerModelLabel,
} from "@/features/processing/model/processing-presentation";
import { ProcessingStatusBadge } from "@/features/sources/components/source-status-badge";

type ProcessingRunOverviewProps = {
  run: BrainProcessingRunDetail;
};

export function ProcessingRunOverview({ run }: ProcessingRunOverviewProps) {
  const finishedAt = processingRunFinishedAt(run);

  return (
    <section
      aria-labelledby="processing-run-overview-heading"
      className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
    >
      <h2
        id="processing-run-overview-heading"
        className="text-[length:var(--text-label)] font-medium text-text-primary"
      >
        Operational summary
      </h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Status
          </dt>
          <dd className="mt-1">
            <ProcessingStatusBadge status={run.status} />
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Source
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {processingRunHeaderTitle(run)}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Provider
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {run.provider ?? "Not started"}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Model
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {run.model ?? "Not started"}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Provider / model
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {providerModelLabel(run.provider, run.model)}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Proposals generated
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {run.proposalCount}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Trigger
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {processingTriggerLabel(run.trigger)}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Attempt
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {run.attemptNumber}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Created
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            <time dateTime={run.createdAt}>{formatDateTime(run.createdAt)}</time>
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Started
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {run.startedAt ? (
              <time dateTime={run.startedAt}>{formatDateTime(run.startedAt)}</time>
            ) : (
              "Not started"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Finished
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {finishedAt ? (
              <time dateTime={finishedAt}>{formatDateTime(finishedAt)}</time>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-caption)] text-text-muted">
            Duration
          </dt>
          <dd className="text-[length:var(--text-label)] text-text-primary">
            {processingRunDetailDuration(run)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
