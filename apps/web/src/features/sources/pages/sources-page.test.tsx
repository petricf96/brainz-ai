import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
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

function sourceListItem(overrides?: Record<string, unknown>) {
  return {
    id: SOURCE_ID,
    type: "PLAIN_TEXT",
    status: "ACTIVE",
    title: "Pricing notes",
    contentPreview: "Annual pricing is fixed…",
    submittedById: "11111111-1111-1111-1111-111111111111",
    createdAt: "2026-07-23T10:00:00.000Z",
    processing: {
      latestRunId: RUN_ID,
      status: "FAILED",
      trigger: "SOURCE_SUBMITTED",
      attemptNumber: 1,
      provider: null,
      model: null,
      proposalCount: 2,
      completedAt: "2026-07-23T10:05:00.000Z",
    },
    ...overrides,
  };
}

function mockSourcesApp(handler?: (url: string, init?: RequestInit) => Response | null) {
  const workspace = defaultWorkspaceResponses({
    organizations: [testOrganization()],
    brainsByOrg: {
      [TEST_ORG_ID]: [
        testBrain({ accessRole: "EDITOR" }),
      ],
    },
  });

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }
      const custom = handler?.(url, init);
      if (custom) {
        return custom;
      }
      return workspace(url) ?? jsonResponse({}, 404);
    }),
  );
}

describe("Sources feature", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("renders source list rows from API data", async () => {
    mockSourcesApp((url) => {
      if (url.includes(`/api/brains/${TEST_BRAIN_ID}/sources`) && !url.includes(SOURCE_ID)) {
        return jsonResponse({
          items: [sourceListItem()],
          nextCursor: null,
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/sources`);

    expect(
      await screen.findByRole("heading", { name: "Sources" }),
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText("Pricing notes")).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Failed").length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("button", { name: "Add Source" }).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Retry" }).length).toBeGreaterThan(
      0,
    );
  });

  it("hides mutation controls for viewers", async () => {
    const workspace = defaultWorkspaceResponses({
      organizations: [testOrganization()],
      brainsByOrg: {
        [TEST_ORG_ID]: [testBrain({ accessRole: "VIEWER" })],
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/refresh")) {
          return jsonResponse(authTokensResponse());
        }
        if (url.includes(`/api/brains/${TEST_BRAIN_ID}/sources`)) {
          return jsonResponse({
            items: [sourceListItem()],
            nextCursor: null,
          });
        }
        return workspace(url) ?? jsonResponse({}, 404);
      }),
    );

    renderApp(`/brains/${TEST_BRAIN_ID}/sources`);
    expect(
      (await screen.findAllByText("Pricing notes")).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Read-only access")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Source" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("opens source detail with content and history", async () => {
    mockSourcesApp((url) => {
      if (url.includes(`/sources/${SOURCE_ID}/processing-runs`)) {
        return jsonResponse({
          items: [
            {
              id: RUN_ID,
              status: "FAILED",
              trigger: "SOURCE_SUBMITTED",
              attemptNumber: 1,
              provider: null,
              model: null,
              error: { code: "PROCESSING_ENGINE_FAILED" },
              proposalCount: 0,
              createdAt: "2026-07-23T10:00:00.000Z",
              startedAt: "2026-07-23T10:01:00.000Z",
              completedAt: null,
              failedAt: "2026-07-23T10:02:00.000Z",
            },
          ],
          nextCursor: null,
        });
      }
      if (url.includes(`/sources/${SOURCE_ID}`)) {
        return jsonResponse({
          id: SOURCE_ID,
          organizationId: TEST_ORG_ID,
          brainId: TEST_BRAIN_ID,
          type: "PLAIN_TEXT",
          status: "ACTIVE",
          title: "Pricing notes",
          content: "Annual pricing is fixed.",
          submittedById: "11111111-1111-1111-1111-111111111111",
          createdAt: "2026-07-23T10:00:00.000Z",
          processing: {
            latestRun: {
              id: RUN_ID,
              status: "FAILED",
              trigger: "SOURCE_SUBMITTED",
              attemptNumber: 1,
              provider: null,
              model: null,
              errorCode: "PROCESSING_ENGINE_FAILED",
              createdAt: "2026-07-23T10:00:00.000Z",
              startedAt: "2026-07-23T10:01:00.000Z",
              completedAt: null,
              failedAt: "2026-07-23T10:02:00.000Z",
            },
            totalRuns: 1,
            proposalCount: 0,
            pendingProposalCount: 0,
            approvedProposalCount: 0,
            rejectedProposalCount: 0,
          },
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/sources/${SOURCE_ID}`);

    expect(
      await screen.findByRole("heading", { name: "Pricing notes" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Annual pricing is fixed.")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Processing history" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Retry processing" }),
    ).toBeInTheDocument();
  });

  it("submits a plain-text source and refreshes the list", async () => {
    const user = userEvent.setup();
    let listed = false;
    mockSourcesApp((url, init) => {
      if (
        url.endsWith(`/api/brains/${TEST_BRAIN_ID}/sources`) &&
        init?.method === "POST"
      ) {
        return jsonResponse(
          {
            id: "33333333-3333-4333-8333-333333333333",
            brainId: TEST_BRAIN_ID,
            type: "PLAIN_TEXT",
            status: "ACTIVE",
            title: "New notes",
            content: "Fresh content body",
            submittedById: "11111111-1111-1111-1111-111111111111",
            createdAt: "2026-07-23T11:00:00.000Z",
          },
          201,
        );
      }
      if (url.includes(`/api/brains/${TEST_BRAIN_ID}/sources`) && !url.includes("/processing")) {
        if (listed) {
          return jsonResponse({
            items: [
              sourceListItem({
                id: "33333333-3333-4333-8333-333333333333",
                title: "New notes",
                contentPreview: "Fresh content body",
                processing: {
                  latestRunId: null,
                  status: "PENDING",
                  trigger: "SOURCE_SUBMITTED",
                  attemptNumber: 1,
                  provider: null,
                  model: null,
                  proposalCount: 0,
                  completedAt: null,
                },
              }),
            ],
            nextCursor: null,
          });
        }
        listed = true;
        return jsonResponse({ items: [], nextCursor: null });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/sources`);
    expect(await screen.findByText("No Sources yet")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Add Source" })[0]!);
    await user.type(screen.getByLabelText("Title (optional)"), "New notes");
    await user.type(screen.getByLabelText("Content"), "Fresh content body");
    await user.click(screen.getByRole("button", { name: "Submit Source" }));

    expect((await screen.findAllByText("New notes")).length).toBeGreaterThan(0);
  });

  it("keeps loaded rows when load-more fails", async () => {
    const user = userEvent.setup();
    mockSourcesApp((url) => {
      if (url.includes(`/api/brains/${TEST_BRAIN_ID}/sources`) && !url.includes(SOURCE_ID)) {
        if (url.includes("cursor=")) {
          return jsonResponse(
            { message: { code: "FORBIDDEN", message: "denied" } },
            403,
          );
        }
        return jsonResponse({
          items: [sourceListItem()],
          nextCursor: "cursor-2",
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/sources`);
    expect(
      (await screen.findAllByText("Pricing notes")).length,
    ).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(
      await screen.findByText("Could not load more Sources."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Pricing notes").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Retry Load More" })).toBeInTheDocument();
  });
});
