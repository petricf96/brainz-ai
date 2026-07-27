import { describe, expect, it } from "vitest";
import {
  normalizeProcessingListFilters,
  processingQueryKeys,
} from "@/features/processing/api/processing-query-keys";
import {
  hasActiveProcessingFilters,
  processingSearchToFilters,
  validateProcessingSearch,
} from "@/features/processing/model/processing-filters";
import {
  hasActiveRuns,
  processingFailureSummary,
  processingRunDetailDuration,
  processingRunDuration,
  processingTimelineSteps,
  providerModelLabel,
} from "@/features/processing/model/processing-presentation";

describe("processing query keys", () => {
  it("scopes keys by brain and normalized filters", () => {
    const key = processingQueryKeys.list("brain-1", {
      status: "FAILED",
      sourceId: "source-1",
    });
    expect(key).toEqual([
      "processing",
      "list",
      "brain-1",
      { status: "FAILED", sourceId: "source-1" },
    ]);
    expect(normalizeProcessingListFilters({ status: "FAILED" })).toEqual({
      status: "FAILED",
    });
  });

  it("scopes detail keys by brain and run id", () => {
    expect(
      processingQueryKeys.detail("brain-1", "run-1"),
    ).toEqual(["processing", "detail", "brain-1", "run-1"]);
  });
});

describe("processing filters", () => {
  it("normalizes invalid URL values", () => {
    expect(
      validateProcessingSearch({
        status: "COMPLETED",
        trigger: "AUTO",
        sourceId: "not-a-uuid",
        provider: "  ",
      }),
    ).toEqual({});
  });

  it("maps search params to API filters", () => {
    expect(
      processingSearchToFilters({
        status: "RUNNING",
        trigger: "MANUAL_RETRY",
        sourceId: "11111111-1111-4111-8111-111111111111",
      }),
    ).toEqual({
      status: "RUNNING",
      trigger: "MANUAL_RETRY",
      sourceId: "11111111-1111-4111-8111-111111111111",
    });
    expect(hasActiveProcessingFilters({ status: "FAILED" })).toBe(true);
    expect(hasActiveProcessingFilters({})).toBe(false);
  });
});

describe("processing presentation", () => {
  it("derives duration without using createdAt as start", () => {
    expect(
      processingRunDuration({
        status: "PENDING",
        startedAt: null,
        completedAt: null,
        failedAt: null,
      }),
    ).toBe("—");

    expect(
      processingRunDuration({
        status: "RUNNING",
        startedAt: "2026-01-01T00:00:00.000Z",
        completedAt: null,
        failedAt: null,
      }, Date.parse("2026-01-01T00:00:10.000Z")),
    ).toBe("10s");

    expect(
      processingRunDuration({
        status: "SUCCEEDED",
        startedAt: "2026-01-01T00:00:00.000Z",
        completedAt: "2026-01-01T00:01:00.000Z",
        failedAt: null,
      }),
    ).toBe("1m");
  });

  it("labels provider/model null state", () => {
    expect(providerModelLabel(null, null)).toBe("Not started");
    expect(providerModelLabel("gemini", "model")).toBe("gemini / model");
  });

  it("maps failure summaries from safe error codes only", () => {
    expect(
      processingFailureSummary({
        status: "FAILED",
        error: { code: "PROCESSING_TIMEOUT" },
      }),
    ).toContain("timed out");
    expect(
      processingFailureSummary({
        status: "FAILED",
        error: null,
      }),
    ).toContain("Processing failed");
  });

  it("detects active runs for polling", () => {
    expect(
      hasActiveRuns([
        { status: "SUCCEEDED" },
        { status: "PENDING" },
      ]),
    ).toBe(true);
    expect(hasActiveRuns([{ status: "FAILED" }])).toBe(false);
  });

  it("builds truthful timeline steps", () => {
    const steps = processingTimelineSteps({
      status: "RUNNING",
      createdAt: "2026-01-01T00:00:00.000Z",
      startedAt: "2026-01-01T00:00:01.000Z",
      completedAt: null,
      failedAt: null,
      cancelledAt: null,
    });
    expect(steps.map((step) => step.state)).toEqual([
      "complete",
      "complete",
      "current",
    ]);
  });

  it("derives detail duration from startedAt only", () => {
    expect(
      processingRunDetailDuration({
        status: "PENDING",
        startedAt: null,
        completedAt: null,
        failedAt: null,
        cancelledAt: null,
      }),
    ).toBe("—");
    expect(
      processingRunDetailDuration({
        status: "SUCCEEDED",
        startedAt: "2026-01-01T00:00:00.000Z",
        completedAt: "2026-01-01T00:01:00.000Z",
        failedAt: null,
        cancelledAt: null,
      }),
    ).toBe("1m");
  });
});
