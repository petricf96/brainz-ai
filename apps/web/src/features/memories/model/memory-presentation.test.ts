import { describe, expect, it } from "vitest";
import {
  memoriesQueryKeys,
  normalizeMemoryListFilters,
} from "@/features/memories/api/memories-query-keys";
import {
  hasActiveMemoryFilters,
  memoriesSearchToFilters,
  validateMemoriesSearch,
} from "@/features/memories/model/memory-filters";
import {
  memoryDisplayTitle,
  memoryStatusLabel,
  memoryTypeLabel,
} from "@/features/memories/model/memory-presentation";

const BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const MEMORY_ID = "11111111-1111-4111-8111-111111111111";
const SOURCE_ID = "22222222-2222-4222-8222-222222222222";

describe("memory query keys", () => {
  it("scopes list and detail by brain", () => {
    expect(memoriesQueryKeys.list(BRAIN_ID, { status: "ACTIVE" })).toEqual([
      "memories",
      "list",
      BRAIN_ID,
      { status: "ACTIVE" },
    ]);
    expect(memoriesQueryKeys.detail(BRAIN_ID, MEMORY_ID)).toEqual([
      "memories",
      "detail",
      BRAIN_ID,
      MEMORY_ID,
    ]);
  });

  it("normalizes omitted status to ACTIVE", () => {
    expect(normalizeMemoryListFilters({})).toEqual({ status: "ACTIVE" });
    expect(
      memoriesQueryKeys.list(BRAIN_ID, { type: "FACT" }),
    ).not.toEqual(memoriesQueryKeys.list(BRAIN_ID, { type: "DECISION" }));
  });
});

describe("memory filters", () => {
  it("defaults ACTIVE and normalizes invalid values", () => {
    expect(validateMemoriesSearch({})).toEqual({
      status: undefined,
      type: undefined,
      sourceId: undefined,
      knowledgeProposalId: undefined,
      createdById: undefined,
    });
    expect(validateMemoriesSearch({ status: "NOPE", type: "FACT" })).toEqual({
      status: undefined,
      type: "FACT",
      sourceId: undefined,
      knowledgeProposalId: undefined,
      createdById: undefined,
    });
    expect(memoriesSearchToFilters({})).toEqual({ status: "ACTIVE" });
    expect(hasActiveMemoryFilters({})).toBe(false);
    expect(hasActiveMemoryFilters({ status: "ARCHIVED", sourceId: SOURCE_ID })).toBe(
      true,
    );
  });

  it("accepts contextual UUID filters", () => {
    const search = validateMemoriesSearch({
      sourceId: SOURCE_ID,
      knowledgeProposalId: "33333333-3333-4333-8333-333333333333",
      createdById: "44444444-4444-4444-8444-444444444444",
    });
    expect(memoriesSearchToFilters(search)).toMatchObject({
      status: "ACTIVE",
      sourceId: SOURCE_ID,
    });
  });
});

describe("memory presentation", () => {
  it("labels status and type safely", () => {
    expect(memoryStatusLabel("ACTIVE")).toBe("Active");
    expect(memoryStatusLabel("ARCHIVED")).toBe("Archived");
    expect(memoryStatusLabel("WEIRD")).toBe("Unknown status");
    expect(memoryTypeLabel("PROCEDURE")).toBe("Procedure");
    expect(memoryDisplayTitle("Policy", "FACT")).toBe("Policy");
    expect(memoryDisplayTitle("", "DECISION")).toBe("Trusted decision memory");
  });
});
