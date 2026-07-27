import { describe, expect, it } from "vitest";
import {
  normalizeProposalListFilters,
  proposalsQueryKeys,
} from "@/features/proposals/api/proposals-query-keys";
import {
  hasActiveProposalFilters,
  proposalsSearchToFilters,
  validateProposalsSearch,
} from "@/features/proposals/model/proposal-filters";
import {
  canReviewKnowledgeProposal,
  proposalStatusLabel,
  proposalTypeLabel,
} from "@/features/proposals/model/proposal-presentation";

const BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PROPOSAL_ID = "11111111-1111-4111-8111-111111111111";
const SOURCE_ID = "22222222-2222-4222-8222-222222222222";

describe("proposal query keys", () => {
  it("scopes list and detail by brain", () => {
    expect(proposalsQueryKeys.list(BRAIN_ID, { status: "PENDING_REVIEW" })).toEqual([
      "proposals",
      "list",
      BRAIN_ID,
      { status: "PENDING_REVIEW" },
    ]);
    expect(proposalsQueryKeys.detail(BRAIN_ID, PROPOSAL_ID)).toEqual([
      "proposals",
      "detail",
      BRAIN_ID,
      PROPOSAL_ID,
    ]);
  });

  it("shares pending factory with list keys", () => {
    expect(proposalsQueryKeys.pending(BRAIN_ID, 10)).toEqual(
      proposalsQueryKeys.list(BRAIN_ID, {
        status: "PENDING_REVIEW",
        limit: 10,
      }),
    );
  });

  it("normalizes omitted status to PENDING_REVIEW", () => {
    expect(normalizeProposalListFilters({})).toEqual({
      status: "PENDING_REVIEW",
    });
  });
});

describe("proposal filters", () => {
  it("defaults pending and normalizes invalid values", () => {
    expect(validateProposalsSearch({})).toEqual({
      status: undefined,
      type: undefined,
      sourceId: undefined,
      processingRunId: undefined,
    });
    expect(validateProposalsSearch({ status: "NOPE", type: "FACT" })).toEqual({
      status: undefined,
      type: "FACT",
      sourceId: undefined,
      processingRunId: undefined,
    });
    expect(proposalsSearchToFilters({})).toEqual({
      status: "PENDING_REVIEW",
    });
    expect(hasActiveProposalFilters({})).toBe(false);
    expect(
      hasActiveProposalFilters({ status: "APPROVED", sourceId: SOURCE_ID }),
    ).toBe(true);
  });

  it("accepts sourceId and processingRunId UUIDs", () => {
    const search = validateProposalsSearch({
      sourceId: SOURCE_ID,
      processingRunId: "33333333-3333-4333-8333-333333333333",
    });
    expect(search.sourceId).toBe(SOURCE_ID);
    expect(proposalsSearchToFilters(search)).toMatchObject({
      status: "PENDING_REVIEW",
      sourceId: SOURCE_ID,
    });
  });
});

describe("proposal presentation", () => {
  it("labels statuses and types safely", () => {
    expect(proposalStatusLabel("PENDING_REVIEW")).toBe("Pending review");
    expect(proposalStatusLabel("WEIRD")).toBe("Unknown status");
    expect(proposalTypeLabel("DECISION")).toBe("Decision");
  });

  it("gates review by role", () => {
    expect(canReviewKnowledgeProposal("VIEWER")).toBe(false);
    expect(canReviewKnowledgeProposal("EDITOR")).toBe(true);
    expect(canReviewKnowledgeProposal("ADMIN")).toBe(true);
    expect(canReviewKnowledgeProposal("ORGANIZATION_OWNER")).toBe(true);
  });
});
