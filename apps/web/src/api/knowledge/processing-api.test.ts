import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getBrainProcessingRunRequest,
  listBrainProcessingRunsRequest,
} from "@/api/knowledge/processing-api";
import { jsonResponse, resetAuthTestState, seedAccessToken } from "@/test/auth-test-utils";

const BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SOURCE_ID = "11111111-1111-4111-8111-111111111111";
const RUN_ID = "22222222-2222-4222-8222-222222222222";

describe("processing-api", () => {
  beforeEach(() => {
    resetAuthTestState();
    seedAccessToken();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("lists brain processing runs without serializing empty filters", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ items: [], nextCursor: null }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await listBrainProcessingRunsRequest(BRAIN_ID, {
      status: "FAILED",
      sourceId: SOURCE_ID,
      limit: 20,
    });

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain(`/api/brains/${BRAIN_ID}/processing-runs?`);
    expect(url).toContain("status=FAILED");
    expect(url).toContain(`sourceId=${SOURCE_ID}`);
    expect(url).toContain("limit=20");
    expect(url).not.toContain("trigger=");
    expect(url).not.toContain("provider=");
    expect(url).not.toContain("cursor=");
  });

  it("passes cursor and trigger when provided", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({
          items: [
            {
              id: RUN_ID,
              brainId: BRAIN_ID,
              source: { id: SOURCE_ID, title: "Notes" },
              status: "SUCCEEDED",
              trigger: "SOURCE_SUBMITTED",
              attemptNumber: 1,
              provider: "gemini",
              model: "gemini-3-flash-preview",
              error: null,
              proposalCount: 1,
              createdAt: "2026-01-01T00:00:00.000Z",
              startedAt: "2026-01-01T00:00:01.000Z",
              completedAt: "2026-01-01T00:00:05.000Z",
              failedAt: null,
            },
          ],
          nextCursor: "cursor-2",
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await listBrainProcessingRunsRequest(BRAIN_ID, {
      trigger: "MANUAL_RETRY",
      cursor: "cursor-1",
      signal: new AbortController().signal,
    });

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain("trigger=MANUAL_RETRY");
    expect(url).toContain("cursor=cursor-1");
    expect(result.items[0]?.source.title).toBe("Notes");
    expect(result.nextCursor).toBe("cursor-2");
  });

  it("gets processing run detail", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({
          id: RUN_ID,
          brainId: BRAIN_ID,
          source: { id: SOURCE_ID, title: "Notes", status: "ACTIVE" },
          status: "FAILED",
          trigger: "MANUAL_RETRY",
          attemptNumber: 2,
          provider: null,
          model: null,
          error: { code: "PROCESSING_TIMEOUT" },
          proposalCount: 0,
          proposals: [],
          retryEligibility: { allowed: true, reason: null },
          createdAt: "2026-01-01T00:00:00.000Z",
          startedAt: null,
          completedAt: null,
          failedAt: "2026-01-01T00:00:30.000Z",
          cancelledAt: null,
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getBrainProcessingRunRequest(BRAIN_ID, RUN_ID);
    expect(result.source.title).toBe("Notes");
    expect(result.retryEligibility.allowed).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      `/api/brains/${BRAIN_ID}/processing-runs/${RUN_ID}`,
    );
  });
});
