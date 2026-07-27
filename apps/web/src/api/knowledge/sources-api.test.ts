import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getSourceRequest,
  listSourceProcessingRunsRequest,
  listSourcesRequest,
  retryProcessingRunRequest,
  submitPlainTextSourceRequest,
} from "@/api/knowledge/sources-api";
import { jsonResponse, resetAuthTestState, seedAccessToken } from "@/test/auth-test-utils";

const BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SOURCE_ID = "11111111-1111-4111-8111-111111111111";
const RUN_ID = "22222222-2222-4222-8222-222222222222";

describe("sources-api", () => {
  beforeEach(() => {
    resetAuthTestState();
    seedAccessToken();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("lists sources without serializing empty filters", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ items: [], nextCursor: null }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await listSourcesRequest(BRAIN_ID, {
      processingStatus: "FAILED",
      limit: 20,
    });

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain(`/api/brains/${BRAIN_ID}/sources?`);
    expect(url).toContain("processingStatus=FAILED");
    expect(url).toContain("limit=20");
    expect(url).not.toContain("status=");
    expect(url).not.toContain("type=");
    expect(url).not.toContain("cursor=");
  });

  it("gets source detail", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({
          id: SOURCE_ID,
          organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          brainId: BRAIN_ID,
          type: "PLAIN_TEXT",
          status: "ACTIVE",
          title: "Notes",
          content: "Body",
          submittedById: "user",
          createdAt: "2026-01-01T00:00:00.000Z",
          processing: {
            latestRun: null,
            totalRuns: 0,
            proposalCount: 0,
            pendingProposalCount: 0,
            approvedProposalCount: 0,
            rejectedProposalCount: 0,
          },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getSourceRequest(BRAIN_ID, SOURCE_ID);
    expect(result.title).toBe("Notes");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      `/api/brains/${BRAIN_ID}/sources/${SOURCE_ID}`,
    );
  });

  it("submits plain text with AbortSignal", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(
          {
            id: SOURCE_ID,
            brainId: BRAIN_ID,
            type: "PLAIN_TEXT",
            status: "ACTIVE",
            title: null,
            content: "Hello",
            submittedById: "user",
            createdAt: "2026-01-01T00:00:00.000Z",
          },
          201,
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    await submitPlainTextSourceRequest(
      BRAIN_ID,
      { content: "Hello", title: null },
      { signal: controller.signal },
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBe(controller.signal);
    expect(JSON.parse(String(init?.body))).toEqual({
      content: "Hello",
      title: null,
    });
  });

  it("lists processing runs and retries", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/retry")) {
          return jsonResponse(
            {
              processingRun: {
                id: "33333333-3333-4333-8333-333333333333",
                sourceId: SOURCE_ID,
                status: "PENDING",
                trigger: "MANUAL_RETRY",
                attemptNumber: 2,
                createdAt: "2026-07-02T00:00:00.000Z",
              },
            },
            201,
          );
        }
        return jsonResponse({ items: [], nextCursor: null });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await listSourceProcessingRunsRequest(BRAIN_ID, SOURCE_ID, {
      status: "FAILED",
    });
    await retryProcessingRunRequest(BRAIN_ID, SOURCE_ID, RUN_ID);

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      `/processing-runs?status=FAILED`,
    );
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      `/processing-runs/${RUN_ID}/retry`,
    );
    expect((fetchMock.mock.calls[1]?.[1] as RequestInit | undefined)?.method).toBe(
      "POST",
    );
  });
});
