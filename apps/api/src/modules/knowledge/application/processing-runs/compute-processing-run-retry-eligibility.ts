import type { ProcessingRunRetryEligibility } from "@brainz/contracts";

type RetryEligibilityInput = {
  actorCanEdit: boolean;
  runId: string;
  runStatus: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  latestRunId: string | null;
  activeRunCount: number;
};

export function computeProcessingRunRetryEligibility(
  input: RetryEligibilityInput,
): ProcessingRunRetryEligibility {
  if (!input.actorCanEdit) {
    return {
      allowed: false,
      reason: "Read-only access.",
    };
  }

  if (!input.latestRunId || input.latestRunId !== input.runId) {
    return {
      allowed: false,
      reason: "Only the latest processing run can be retried.",
    };
  }

  if (input.runStatus !== "FAILED" && input.runStatus !== "CANCELLED") {
    return {
      allowed: false,
      reason: "Processing runs that are still pending or running cannot be retried.",
    };
  }

  if (input.activeRunCount > 0) {
    return {
      allowed: false,
      reason: "A processing run is already active for this Source.",
    };
  }

  return {
    allowed: true,
    reason: null,
  };
}
