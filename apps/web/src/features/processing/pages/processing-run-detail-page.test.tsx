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
const PROPOSAL_ID = "33333333-3333-4333-8333-333333333333";

function processingRunDetail(overrides?: Record<string, unknown>) {
  return {
    id: RUN_ID,
    brainId: TEST_BRAIN_ID,
    source: { id: SOURCE_ID, title: "Pricing notes", status: "ACTIVE" },
    status: "FAILED",
    trigger: "SOURCE_SUBMITTED",
    attemptNumber: 1,
    provider: "gemini",
    model: "gemini-3-flash-preview",
    error: { code: "PROCESSING_TIMEOUT" },
    proposalCount: 1,
    proposals: [
      {
        id: PROPOSAL_ID,
        title: "Annual pricing is fixed",
        type: "FACT",
        status: "PENDING_REVIEW",
        createdAt: "2026-07-23T10:00:00.000Z",
      },
    ],
    retryEligibility: { allowed: true, reason: null },
    createdAt: "2026-07-23T09:59:00.000Z",
    startedAt: "2026-07-23T10:00:00.000Z",
    completedAt: null,
    failedAt: "2026-07-23T10:00:30.000Z",
    cancelledAt: null,
    ...overrides,
  };
}

function mockDetailApp(
  handler?: (url: string, init?: RequestInit) => Response | null,
) {
  const workspace = defaultWorkspaceResponses({
    organizations: [testOrganization()],
    brainsByOrg: {
      [TEST_ORG_ID]: [testBrain({ accessRole: "EDITOR" })],
    },
  });

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }
      if (url.includes(`/processing-runs/${RUN_ID}`)) {
        const custom = handler?.(url, init);
        if (custom) {
          return custom;
        }
        return jsonResponse(processingRunDetail());
      }
      return workspace(url) ?? jsonResponse({}, 404);
    }),
  );
}

describe("Processing run detail", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("renders detail overview, proposals and failure state", async () => {
    mockDetailApp();

    renderApp(`/brains/${TEST_BRAIN_ID}/processing/${RUN_ID}`);

    expect(
      await screen.findByRole("heading", { name: "Processing run" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Pricing notes").length).toBeGreaterThan(0);
    expect(screen.getByText("Generated proposals")).toBeInTheDocument();
    expect(screen.getAllByText("Annual pricing is fixed").length).toBeGreaterThan(0);
    expect(screen.getByText("Processing failed")).toBeInTheDocument();
    expect(screen.getByText(/timed out/i)).toBeInTheDocument();
  });

  it("shows retry confirmation and calls retry endpoint", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }
      if (
        url.includes(`/sources/${SOURCE_ID}/processing-runs/${RUN_ID}/retry`) &&
        init?.method === "POST"
      ) {
        return jsonResponse({
          processingRun: {
            id: "44444444-4444-4444-8444-444444444444",
            sourceId: SOURCE_ID,
            status: "PENDING",
            trigger: "MANUAL_RETRY",
            attemptNumber: 2,
            createdAt: "2026-07-23T10:05:00.000Z",
          },
        });
      }
      if (url.includes(`/processing-runs/${RUN_ID}`)) {
        return jsonResponse(processingRunDetail());
      }
      return (
        defaultWorkspaceResponses({
          organizations: [testOrganization()],
          brainsByOrg: {
            [TEST_ORG_ID]: [testBrain({ accessRole: "EDITOR" })],
          },
        })(url) ?? jsonResponse({}, 404)
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp(`/brains/${TEST_BRAIN_ID}/processing/${RUN_ID}`);

    await userEvent.click(
      await screen.findByRole("button", { name: "Retry processing" }),
    );
    const confirmButtons = screen.getAllByRole("button", {
      name: "Retry processing",
    });
    await userEvent.click(confirmButtons[confirmButtons.length - 1]!);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input, init]) =>
          String(input).includes(
            `/sources/${SOURCE_ID}/processing-runs/${RUN_ID}/retry`,
          ) && init?.method === "POST",
        ),
      ).toBe(true);
    });
  });

  it("hides retry for viewer role eligibility", async () => {
    mockDetailApp(() =>
      jsonResponse(
        processingRunDetail({
          retryEligibility: {
            allowed: false,
            reason: "Read-only access.",
          },
        }),
      ),
    );

    renderApp(`/brains/${TEST_BRAIN_ID}/processing/${RUN_ID}`);

    expect(
      await screen.findByText("Read-only access."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Retry processing" }),
    ).not.toBeInTheDocument();
  });
});
