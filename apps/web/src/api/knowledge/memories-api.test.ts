import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getMemoryRequest,
  listMemoriesRequest,
} from "@/api/knowledge/memories-api";
import { jsonResponse, resetAuthTestState, seedAccessToken } from "@/test/auth-test-utils";

const BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const MEMORY_ID = "11111111-1111-4111-8111-111111111111";

describe("memories-api", () => {
  beforeEach(() => {
    resetAuthTestState();
    seedAccessToken();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("lists memories and omits empty filters", async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ items: [], nextCursor: null }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await listMemoriesRequest(BRAIN_ID, {
      status: "ACTIVE",
      limit: 20,
    });

    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain(`/api/brains/${BRAIN_ID}/memories?`);
    expect(url).toContain("status=ACTIVE");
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

    await listMemoriesRequest(BRAIN_ID, { signal });
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(signal);

    fetchMock.mockImplementation(async () =>
      jsonResponse({
        id: MEMORY_ID,
        organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        brainId: BRAIN_ID,
        type: "FACT",
        status: "ACTIVE",
        title: "Title",
        content: "Body",
        source: {
          id: "22222222-2222-4222-8222-222222222222",
          type: "PLAIN_TEXT",
          title: "Source",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        proposal: {
          id: "33333333-3333-4333-8333-333333333333",
          type: "FACT",
          title: "Proposal",
          confidence: null,
          reviewedById: null,
          reviewedAt: null,
        },
        createdById: "user",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    );

    await getMemoryRequest(BRAIN_ID, MEMORY_ID, { signal });
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      `/api/brains/${BRAIN_ID}/memories/${MEMORY_ID}`,
    );
    expect(fetchMock.mock.calls[1]?.[1]?.signal).toBe(signal);
  });
});
