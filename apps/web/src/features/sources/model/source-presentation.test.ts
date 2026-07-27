import { describe, expect, it } from "vitest";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";
import {
  hasActiveSourceFilters,
  sourcesSearchToFilters,
  validateSourcesSearch,
} from "@/features/sources/model/source-filters";
import {
  canRetryProcessing,
  canSubmitSource,
  isListItemRetryable,
  isProcessingRunRetryable,
} from "@/features/sources/model/source-presentation";
import type { SourceListItem } from "@brainz/contracts";

const BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SOURCE_ID = "11111111-1111-4111-8111-111111111111";

describe("sourcesQueryKeys", () => {
  it("scopes list and detail keys", () => {
    expect(sourcesQueryKeys.list(BRAIN_ID, { processingStatus: "FAILED" })).toEqual([
      "sources",
      "list",
      BRAIN_ID,
      { processingStatus: "FAILED" },
    ]);
    expect(sourcesQueryKeys.detail(BRAIN_ID, SOURCE_ID)).toEqual([
      "sources",
      "detail",
      BRAIN_ID,
      SOURCE_ID,
    ]);
    expect(
      sourcesQueryKeys.list(BRAIN_ID, { processingStatus: "FAILED" }),
    ).not.toEqual(sourcesQueryKeys.list(BRAIN_ID, { processingStatus: "RUNNING" }));
  });
});

describe("source filters", () => {
  it("ignores invalid search values", () => {
    expect(
      validateSourcesSearch({
        status: "NOPE",
        type: "PLAIN_TEXT",
        processingStatus: "FAILED",
      }),
    ).toEqual({
      status: undefined,
      type: "PLAIN_TEXT",
      processingStatus: "FAILED",
    });
  });

  it("maps search to API filters", () => {
    const search = validateSourcesSearch({
      processingStatus: "PENDING",
    });
    expect(sourcesSearchToFilters(search)).toEqual({
      processingStatus: "PENDING",
    });
    expect(hasActiveSourceFilters(search)).toBe(true);
    expect(hasActiveSourceFilters({})).toBe(false);
  });
});

describe("retry eligibility", () => {
  it("infers retry from failed or cancelled latest status", () => {
    expect(isProcessingRunRetryable({ status: "FAILED" })).toBe(true);
    expect(isProcessingRunRetryable({ status: "CANCELLED" })).toBe(true);
    expect(isProcessingRunRetryable({ status: "SUCCEEDED" })).toBe(false);
    expect(isProcessingRunRetryable({ status: "RUNNING" })).toBe(false);
    expect(isProcessingRunRetryable(null)).toBe(false);
  });

  it("gates mutations by access role", () => {
    expect(canSubmitSource("VIEWER")).toBe(false);
    expect(canRetryProcessing("VIEWER")).toBe(false);
    expect(canSubmitSource("EDITOR")).toBe(true);
    expect(canRetryProcessing("ORGANIZATION_OWNER")).toBe(true);
  });

  it("checks list item retry from processing summary", () => {
    const item = {
      processing: { status: "FAILED", latestRunId: "run" },
    } as SourceListItem;
    expect(isListItemRetryable(item)).toBe(true);
  });
});
