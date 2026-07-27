import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "@/test/render-app";
import {
  authTokensResponse,
  jsonResponse,
  resetAuthTestState,
} from "@/test/auth-test-utils";
import {
  defaultWorkspaceResponses,
  TEST_BRAIN_ID,
  TEST_ORG_ID,
  testBrain,
  testOrganization,
} from "@/test/workspace-test-utils";

const SOURCE_ID = "11111111-1111-4111-8111-111111111111";
const RUN_ID = "22222222-2222-4222-8222-222222222222";

function processingRunItem(overrides?: Record<string, unknown>) {
  return {
    id: RUN_ID,
    brainId: TEST_BRAIN_ID,
    source: { id: SOURCE_ID, title: "Pricing notes" },
    status: "FAILED",
    trigger: "SOURCE_SUBMITTED",
    attemptNumber: 1,
    provider: "gemini",
    model: "gemini-3-flash-preview",
    error: { code: "PROCESSING_TIMEOUT" },
    proposalCount: 0,
    createdAt: "2026-07-23T10:00:00.000Z",
    startedAt: "2026-07-23T10:00:01.000Z",
    completedAt: null,
    failedAt: "2026-07-23T10:00:30.000Z",
    ...overrides,
  };
}

function mockProcessingApp(
  handler?: (url: string, init?: RequestInit) => Response | null,
) {
  const workspace = defaultWorkspaceResponses({
    organizations: [testOrganization()],
    brainsByOrg: {
      [TEST_ORG_ID]: [testBrain({ accessRole: "EDITOR" })],
    },
  });

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/auth/refresh")) {
      return jsonResponse(authTokensResponse());
    }
    if (url.includes("/processing-runs")) {
      const custom = handler?.(url, init);
      if (custom) {
        return custom;
      }
      return jsonResponse({
        items: [processingRunItem()],
        nextCursor: null,
      });
    }
    return workspace(url) ?? jsonResponse({}, 404);
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Processing feature", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("renders processing runs from API data", async () => {
    mockProcessingApp();

    renderApp(`/brains/${TEST_BRAIN_ID}/processing`);

    expect(
      await screen.findByRole("heading", { name: "Processing" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText("Pricing notes").length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText("Failed").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/timed out/i).length).toBeGreaterThan(0);
  });

  it("shows filtered empty state and resets filters", async () => {
    mockProcessingApp((url) => {
      if (!url.includes("/processing-runs")) {
        return null;
      }
      if (url.includes("status=RUNNING")) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/processing?status=RUNNING`);

    expect(
      await screen.findByText("No processing runs match these filters."),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getAllByRole("button", { name: "Reset filters" })[0]!,
    );

    await waitFor(() => {
      expect(window.location.search).not.toContain("status=");
    });
  });

  it("requests sourceId filter for Source detail deep links", async () => {
    const fetchMock = mockProcessingApp();

    renderApp(
      `/brains/${TEST_BRAIN_ID}/processing?sourceId=${SOURCE_ID}`,
    );

    expect(
      await screen.findByRole("heading", { name: "Processing" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) =>
          String(input).includes(`sourceId=${SOURCE_ID}`),
        ),
      ).toBe(true);
    });

    expect(await screen.findByText(/Filtered to one Source/i)).toBeInTheDocument();
  });

  it("loads more with cursor pagination", async () => {
    mockProcessingApp((url) => {
      if (!url.includes("/processing-runs")) {
        return null;
      }
      if (url.includes("cursor=page-1")) {
        return jsonResponse({
          items: [
            processingRunItem({
              id: "33333333-3333-4333-8333-333333333333",
              source: { id: SOURCE_ID, title: "Second run" },
            }),
          ],
          nextCursor: null,
        });
      }
      return jsonResponse({
        items: [processingRunItem()],
        nextCursor: "page-1",
      });
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/processing`);

    await waitFor(() => {
      expect(screen.getAllByText("Pricing notes").length).toBeGreaterThan(0);
    });

    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    await waitFor(() => {
      expect(screen.getAllByText("Second run").length).toBeGreaterThan(0);
    });
  });
});
