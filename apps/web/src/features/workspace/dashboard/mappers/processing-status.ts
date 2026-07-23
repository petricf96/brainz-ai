import type { ProcessingRunStatus } from "@brainz/contracts";

export type DashboardStatusTone = "neutral" | "info" | "warning" | "danger" | "success";

export type ProcessingStatusPresentation = {
  label: string;
  tone: DashboardStatusTone;
  description: string;
};

const PROCESSING_STATUS_MAP: Record<
  ProcessingRunStatus,
  ProcessingStatusPresentation
> = {
  PENDING: {
    label: "Queued",
    tone: "neutral",
    description: "Waiting to start",
  },
  RUNNING: {
    label: "Processing",
    tone: "info",
    description: "Work in progress",
  },
  SUCCEEDED: {
    label: "Completed",
    tone: "success",
    description: "Finished successfully",
  },
  FAILED: {
    label: "Failed",
    tone: "danger",
    description: "Needs attention",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "neutral",
    description: "Stopped before completion",
  },
};

export function presentProcessingStatus(
  status: ProcessingRunStatus | null | undefined,
): ProcessingStatusPresentation {
  if (!status) {
    return {
      label: "Not processed",
      tone: "neutral",
      description: "No processing run yet",
    };
  }

  return (
    PROCESSING_STATUS_MAP[status] ?? {
      label: status,
      tone: "neutral" as const,
      description: "Unrecognized status",
    }
  );
}

export function processingStatusClass(tone: DashboardStatusTone): string {
  switch (tone) {
    case "danger":
      return "text-destructive";
    case "warning":
      return "text-warning";
    case "success":
      return "text-success";
    case "info":
      return "text-text-primary";
    default:
      return "text-text-secondary";
  }
}
