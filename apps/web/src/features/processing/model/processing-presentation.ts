import type {
  BrainProcessingRunDetail,
  BrainProcessingRunSummary,
  ProcessingRunStatus,
} from "@brainz/contracts";
import {
  formatDuration,
  processingErrorLabel,
  processingStatusLabel,
  processingTriggerLabel,
  sourceDisplayTitle,
} from "@/features/sources/model/source-presentation";

export {
  formatDuration,
  processingErrorLabel,
  processingStatusLabel,
  processingTriggerLabel,
  sourceDisplayTitle,
};

export function isActiveProcessingStatus(
  status: ProcessingRunStatus | null | undefined,
): boolean {
  return status === "PENDING" || status === "RUNNING";
}

export function hasActiveRuns(
  runs: Pick<BrainProcessingRunSummary, "status">[],
): boolean {
  return runs.some((run) => isActiveProcessingStatus(run.status));
}

export function providerModelLabel(
  provider: string | null,
  model: string | null,
): string {
  if (!provider && !model) {
    return "Not started";
  }
  if (provider && model) {
    return `${provider} / ${model}`;
  }
  return provider ?? model ?? "Not started";
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function processingRunDuration(
  run: Pick<
    BrainProcessingRunSummary,
    "status" | "startedAt" | "completedAt" | "failedAt"
  >,
  now = Date.now(),
): string {
  if (run.status === "PENDING") {
    return "—";
  }

  if (!run.startedAt) {
    return "Not started";
  }

  if (run.status === "RUNNING") {
    const duration = formatDuration(run.startedAt, new Date(now).toISOString());
    return duration ?? "—";
  }

  const endedAt = run.completedAt ?? run.failedAt;
  const duration = formatDuration(run.startedAt, endedAt);
  return duration ?? "—";
}

export function processingRunTimestamp(
  run: Pick<
    BrainProcessingRunSummary,
    "status" | "startedAt" | "createdAt" | "completedAt" | "failedAt"
  >,
): { label: string; value: string | null } {
  if (run.startedAt) {
    return { label: "Started", value: run.startedAt };
  }
  return { label: "Created", value: run.createdAt };
}

export function shortenSourceId(sourceId: string): string {
  return sourceId.slice(0, 8);
}

export function processingFailureSummary(
  run: Pick<BrainProcessingRunSummary, "status" | "error">,
): string | null {
  if (run.status !== "FAILED" && run.status !== "CANCELLED") {
    return null;
  }

  const code = run.error?.code;
  if (!code) {
    return "Processing failed. Review the Source and try again if retry is available.";
  }

  return processingErrorLabel(
    code,
    "Processing failed. Review the Source and try again if retry is available.",
  );
}

export function processingRunFinishedAt(
  run: Pick<
    BrainProcessingRunDetail,
    "completedAt" | "failedAt" | "cancelledAt"
  >,
): string | null {
  return run.completedAt ?? run.failedAt ?? run.cancelledAt;
}

export function processingRunDetailDuration(
  run: Pick<
    BrainProcessingRunDetail,
    "status" | "startedAt" | "completedAt" | "failedAt" | "cancelledAt"
  >,
  now = Date.now(),
): string {
  if (run.status === "PENDING") {
    return "—";
  }

  if (!run.startedAt) {
    return "Not started";
  }

  if (run.status === "RUNNING") {
    const duration = formatDuration(run.startedAt, new Date(now).toISOString());
    return duration ?? "—";
  }

  const endedAt = processingRunFinishedAt(run);
  const duration = formatDuration(run.startedAt, endedAt);
  return duration ?? "—";
}

export function processingRunHeaderTitle(
  run: Pick<BrainProcessingRunDetail, "source">,
): string {
  const title = run.source.title?.trim();
  return title ? sourceDisplayTitle(title) : `Source ${shortenSourceId(run.source.id)}`;
}

export function proposalsEmptyCopy(
  status: ProcessingRunStatus,
): { title: string; description: string } {
  switch (status) {
    case "PENDING":
    case "RUNNING":
      return {
        title: "No proposals yet",
        description: "Proposals may appear after processing completes.",
      };
    case "SUCCEEDED":
      return {
        title: "No proposals were generated from this Source.",
        description: "Processing completed without creating proposals.",
      };
    case "FAILED":
    case "CANCELLED":
      return {
        title: "No proposals were generated before processing failed.",
        description: "Review the Source and retry when appropriate.",
      };
    default:
      return {
        title: "No proposals yet",
        description: "Proposals may appear after processing completes.",
      };
  }
}

export type ProcessingTimelineStep = {
  key: "created" | "started" | "finished";
  label: string;
  state: "complete" | "current" | "pending" | "failed";
  value: string | null;
};

export function processingTimelineSteps(
  run: Pick<
    BrainProcessingRunDetail,
    | "status"
    | "createdAt"
    | "startedAt"
    | "completedAt"
    | "failedAt"
    | "cancelledAt"
  >,
): ProcessingTimelineStep[] {
  const finishedAt = processingRunFinishedAt(run);
  const finishedLabel =
    run.status === "FAILED"
      ? "Failed"
      : run.status === "CANCELLED"
        ? "Cancelled"
        : "Finished";

  const startedState =
    run.startedAt !== null
      ? "complete"
      : run.status === "PENDING"
        ? "pending"
        : "current";

  let finishedState: ProcessingTimelineStep["state"] = "pending";
  if (finishedAt) {
    finishedState = run.status === "FAILED" ? "failed" : "complete";
  } else if (run.status === "RUNNING") {
    finishedState = "current";
  }

  return [
    {
      key: "created",
      label: "Created",
      state: "complete",
      value: run.createdAt,
    },
    {
      key: "started",
      label: "Started",
      state: startedState,
      value: run.startedAt,
    },
    {
      key: "finished",
      label: finishedLabel,
      state: finishedState,
      value: finishedAt,
    },
  ];
}

export function visibleRunMetrics(
  runs: BrainProcessingRunSummary[],
): {
  visible: number;
  running: number;
  failed: number;
} {
  return {
    visible: runs.length,
    running: runs.filter((run) => isActiveProcessingStatus(run.status)).length,
    failed: runs.filter((run) => run.status === "FAILED").length,
  };
}
