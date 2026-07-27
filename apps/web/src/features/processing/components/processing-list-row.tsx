import type { BrainProcessingRunSummary } from "@brainz/contracts";
import { Link } from "@tanstack/react-router";
import { ProcessingStatusBadge } from "@/features/sources/components/source-status-badge";
import {
  formatDateTime,
  processingFailureSummary,
  processingRunDuration,
  processingRunTimestamp,
  processingTriggerLabel,
  providerModelLabel,
  shortenSourceId,
  sourceDisplayTitle,
} from "@/features/processing/model/processing-presentation";

type ProcessingRunRowProps = {
  brainId: string;
  run: BrainProcessingRunSummary;
};

function SourceLink({ brainId, run }: ProcessingRunRowProps) {
  const title = run.source.title?.trim();
  const label = title
    ? sourceDisplayTitle(title)
    : `Source ${shortenSourceId(run.source.id)}`;

  return (
    <Link
      to="/brains/$brainId/sources/$sourceId"
      params={{ brainId, sourceId: run.source.id }}
      className="font-medium text-text-primary underline-offset-2 hover:underline"
    >
      {label}
    </Link>
  );
}

export function ProcessingListRow({ brainId, run }: ProcessingRunRowProps) {
  const timestamp = processingRunTimestamp(run);
  const failure = processingFailureSummary(run);

  return (
    <tr className="border-b border-border last:border-b-0">
      <td className="px-3 py-3 align-top">
        <SourceLink brainId={brainId} run={run} />
        {failure ? (
          <p className="mt-1 text-[length:var(--text-caption)] text-destructive">
            {failure}
          </p>
        ) : null}
      </td>
      <td className="px-3 py-3 align-top">
        <ProcessingStatusBadge status={run.status} />
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-label)] text-text-secondary sm:table-cell">
        {processingTriggerLabel(run.trigger)}
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-label)] text-text-secondary md:table-cell">
        {run.attemptNumber}
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-label)] text-text-secondary lg:table-cell">
        {providerModelLabel(run.provider, run.model)}
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-label)] text-text-secondary md:table-cell">
        {run.proposalCount}
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-label)] text-text-secondary lg:table-cell">
        {timestamp.value ? (
          <time dateTime={timestamp.value}>{formatDateTime(timestamp.value)}</time>
        ) : (
          "—"
        )}
      </td>
      <td className="hidden px-3 py-3 align-top text-[length:var(--text-label)] text-text-secondary xl:table-cell">
        {processingRunDuration(run)}
      </td>
      <td className="px-3 py-3 align-top">
        <div className="flex flex-col gap-1">
          <Link
            to="/brains/$brainId/processing/$processingRunId"
            params={{ brainId, processingRunId: run.id }}
            className="text-[length:var(--text-label)] text-text-primary underline-offset-2 hover:underline"
          >
            Open run
          </Link>
          <Link
            to="/brains/$brainId/sources/$sourceId"
            params={{ brainId, sourceId: run.source.id }}
            className="text-[length:var(--text-caption)] text-text-secondary underline-offset-2 hover:underline"
          >
            View Source
          </Link>
        </div>
      </td>
    </tr>
  );
}

export function ProcessingListCard({ brainId, run }: ProcessingRunRowProps) {
  const timestamp = processingRunTimestamp(run);
  const failure = processingFailureSummary(run);

  return (
    <article className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <SourceLink brainId={brainId} run={run} />
        <ProcessingStatusBadge status={run.status} />
      </div>

      <dl className="mt-3 grid gap-2 text-[length:var(--text-label)] text-text-secondary">
        <div className="flex justify-between gap-3">
          <dt>Trigger</dt>
          <dd className="text-text-primary">{processingTriggerLabel(run.trigger)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Attempt</dt>
          <dd className="text-text-primary">{run.attemptNumber}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Provider / model</dt>
          <dd className="text-right text-text-primary">
            {providerModelLabel(run.provider, run.model)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Proposals</dt>
          <dd className="text-text-primary">{run.proposalCount}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{timestamp.label}</dt>
          <dd className="text-text-primary">
            {timestamp.value ? (
              <time dateTime={timestamp.value}>
                {formatDateTime(timestamp.value)}
              </time>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Duration</dt>
          <dd className="text-text-primary">{processingRunDuration(run)}</dd>
        </div>
      </dl>

      {failure ? (
        <p className="mt-3 text-[length:var(--text-label)] text-destructive">
          {failure}
        </p>
      ) : null}

      <Link
        to="/brains/$brainId/processing/$processingRunId"
        params={{ brainId, processingRunId: run.id }}
        className="mt-3 inline-block text-[length:var(--text-label)] text-text-primary underline-offset-2 hover:underline"
      >
        Open run
      </Link>
      <Link
        to="/brains/$brainId/sources/$sourceId"
        params={{ brainId, sourceId: run.source.id }}
        className="mt-2 ml-3 inline-block text-[length:var(--text-label)] text-text-secondary underline-offset-2 hover:underline"
      >
        View Source
      </Link>
    </article>
  );
}
