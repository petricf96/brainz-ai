import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveKnowledgeProposalRequest,
  getKnowledgeProposalRequest,
  listKnowledgeProposalsRequest,
  rejectKnowledgeProposalRequest,
} from "@/api/knowledge/proposals-api";
import { jsonResponse, resetAuthTestState, seedAccessToken } from "@/test/auth-test-utils";

const BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PROPOSAL_ID = "11111111-1111-4111-8111-111111111111";

describe("proposals-api", () => {
  beforeEach(() => {
    resetAuthTestState();
    seedAccessToken();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("lists proposals and omits empty filters", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ items: [], nextCursor: null }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await listKnowledgeProposalsRequest(BRAIN_ID, {
      status: "PENDING_REVIEW",
      limit: 20,
    });

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain(`/api/brains/${BRAIN_ID}/knowledge-proposals?`);
    expect(url).toContain("status=PENDING_REVIEW");
    expect(url).toContain("limit=20");
    expect(url).not.toContain("type=");
    expect(url).not.toContain("sourceId=");
    expect(url).not.toContain("cursor=");
  });

  it("passes AbortSignal for list and detail", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ items: [], nextCursor: null }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;

    await listKnowledgeProposalsRequest(BRAIN_ID, { signal });
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(signal);

    fetchMock.mockImplementation(async () =>
      jsonResponse({
        id: PROPOSAL_ID,
        organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        brainId: BRAIN_ID,
        type: "FACT",
        status: "PENDING_REVIEW",
        title: "Title",
        content: "Body",
        confidence: null,
        source: {
          id: "22222222-2222-4222-8222-222222222222",
          type: "PLAIN_TEXT",
          title: "Source",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        processingRun: {
          id: "33333333-3333-4333-8333-333333333333",
          attemptNumber: 1,
          trigger: "SOURCE_SUBMITTED",
          provider: null,
          model: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          completedAt: null,
        },
        review: {
          reviewedById: null,
          reviewedAt: null,
          rejectionReason: null,
        },
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    );

    await getKnowledgeProposalRequest(BRAIN_ID, PROPOSAL_ID, { signal });
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      `/api/brains/${BRAIN_ID}/knowledge-proposals/${PROPOSAL_ID}`,
    );
    expect(fetchMock.mock.calls[1]?.[1]?.signal).toBe(signal);
  });

  it("approves with exact expectedUpdatedAt", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          expectedUpdatedAt: "2026-07-23T12:00:00.000Z",
        });
        return jsonResponse({
          proposal: {
            id: PROPOSAL_ID,
            status: "APPROVED",
            reviewedById: "user",
            reviewedAt: "2026-07-23T12:01:00.000Z",
            updatedAt: "2026-07-23T12:01:00.000Z",
          },
          memory: {
            id: "44444444-4444-4444-8444-444444444444",
            organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            brainId: BRAIN_ID,
            sourceId: "22222222-2222-4222-8222-222222222222",
            knowledgeProposalId: PROPOSAL_ID,
            type: "FACT",
            status: "ACTIVE",
            title: "Title",
            content: "Body",
            createdById: "user",
            createdAt: "2026-07-23T12:01:00.000Z",
            updatedAt: "2026-07-23T12:01:00.000Z",
          },
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await approveKnowledgeProposalRequest(BRAIN_ID, PROPOSAL_ID, {
      expectedUpdatedAt: "2026-07-23T12:00:00.000Z",
    });

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      `/api/brains/${BRAIN_ID}/knowledge-proposals/${PROPOSAL_ID}/approve`,
    );
  });

  it("rejects with expectedUpdatedAt and reason", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          expectedUpdatedAt: "2026-07-23T12:00:00.000Z",
          reason: "Not accurate",
        });
        return jsonResponse({
          proposal: {
            id: PROPOSAL_ID,
            status: "REJECTED",
            reviewedById: "user",
            reviewedAt: "2026-07-23T12:01:00.000Z",
            updatedAt: "2026-07-23T12:01:00.000Z",
          },
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await rejectKnowledgeProposalRequest(BRAIN_ID, PROPOSAL_ID, {
      expectedUpdatedAt: "2026-07-23T12:00:00.000Z",
      reason: "Not accurate",
    });
  });
});
