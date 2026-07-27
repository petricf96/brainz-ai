import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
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

const PROPOSAL_ID = "11111111-1111-4111-8111-111111111111";
const SOURCE_ID = "22222222-2222-4222-8222-222222222222";
const RUN_ID = "33333333-3333-4333-8333-333333333333";
const UPDATED_AT = "2026-07-23T12:00:00.000Z";

function proposalListItem(overrides?: Record<string, unknown>) {
  return {
    id: PROPOSAL_ID,
    type: "FACT",
    status: "PENDING_REVIEW",
    title: "Annual pricing is fixed",
    contentPreview: "Pricing remains fixed for the fiscal year…",
    confidence: null,
    source: {
      id: SOURCE_ID,
      type: "PLAIN_TEXT",
      title: "Pricing notes",
    },
    processingRun: {
      id: RUN_ID,
      attemptNumber: 1,
      provider: null,
      model: null,
    },
    createdAt: "2026-07-23T10:00:00.000Z",
    reviewedAt: null,
    ...overrides,
  };
}

function proposalDetail(overrides?: Record<string, unknown>) {
  return {
    id: PROPOSAL_ID,
    organizationId: TEST_ORG_ID,
    brainId: TEST_BRAIN_ID,
    type: "FACT",
    status: "PENDING_REVIEW",
    title: "Annual pricing is fixed",
    content: "Pricing remains fixed for the fiscal year.",
    confidence: null,
    source: {
      id: SOURCE_ID,
      type: "PLAIN_TEXT",
      title: "Pricing notes",
      createdAt: "2026-07-23T09:00:00.000Z",
    },
    processingRun: {
      id: RUN_ID,
      attemptNumber: 1,
      trigger: "SOURCE_SUBMITTED",
      provider: null,
      model: null,
      createdAt: "2026-07-23T09:30:00.000Z",
      completedAt: "2026-07-23T09:35:00.000Z",
    },
    review: {
      reviewedById: null,
      reviewedAt: null,
      rejectionReason: null,
    },
    createdAt: "2026-07-23T10:00:00.000Z",
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function mockProposalsApp(
  handler?: (url: string, init?: RequestInit) => Response | null,
  accessRole: "VIEWER" | "EDITOR" | "ADMIN" | "ORGANIZATION_OWNER" = "EDITOR",
) {
  const workspace = defaultWorkspaceResponses({
    organizations: [testOrganization()],
    brainsByOrg: {
      [TEST_ORG_ID]: [testBrain({ accessRole })],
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

describe("Proposals feature", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("renders queue rows from API data", async () => {
    mockProposalsApp((url) => {
      if (
        url.includes(`/api/brains/${TEST_BRAIN_ID}/knowledge-proposals`) &&
        !url.includes(PROPOSAL_ID)
      ) {
        return jsonResponse({
          items: [proposalListItem()],
          nextCursor: null,
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals`);

    expect(
      await screen.findByRole("heading", { name: "Knowledge Proposals" }),
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText("Annual pricing is fixed")).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Pending review").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pricing notes").length).toBeGreaterThan(0);
  });

  it("shows calm empty pending queue", async () => {
    mockProposalsApp((url) => {
      if (url.includes(`/api/brains/${TEST_BRAIN_ID}/knowledge-proposals`)) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals`);

    expect(
      await screen.findByText("No proposals currently require review."),
    ).toBeInTheDocument();
  });

  it("loads more and preserves rows on next-page error", async () => {
    mockProposalsApp((url) => {
      if (
        url.includes(`/api/brains/${TEST_BRAIN_ID}/knowledge-proposals`) &&
        !url.includes(PROPOSAL_ID)
      ) {
        if (url.includes("cursor=")) {
          return jsonResponse(
            { message: { code: "FORBIDDEN", message: "denied" } },
            403,
          );
        }
        return jsonResponse({
          items: [proposalListItem()],
          nextCursor: "cursor-2",
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals`);
    expect(
      (await screen.findAllByText("Annual pricing is fixed")).length,
    ).toBeGreaterThan(0);

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(
      await screen.findByText("Could not load more proposals."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Annual pricing is fixed").length).toBeGreaterThan(
      0,
    );
  });

  it("opens review detail with proposed content and provenance", async () => {
    mockProposalsApp((url) => {
      if (url.includes(`/knowledge-proposals/${PROPOSAL_ID}`)) {
        return jsonResponse(proposalDetail());
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);

    expect(
      await screen.findByRole("heading", { name: "Annual pricing is fixed" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Proposed knowledge")).toBeInTheDocument();
    expect(
      screen.getByText("Pricing remains fixed for the fiscal year."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pricing notes" })).toHaveAttribute(
      "href",
      `/brains/${TEST_BRAIN_ID}/sources/${SOURCE_ID}`,
    );
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
  });

  it("hides review actions for Viewer", async () => {
    mockProposalsApp((url) => {
      if (url.includes(`/knowledge-proposals/${PROPOSAL_ID}`)) {
        return jsonResponse(proposalDetail());
      }
      return null;
    }, "VIEWER");

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);

    expect(
      await screen.findByText(/Approve and reject require Editor access/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  });

  it("shows rejected terminal state without actions", async () => {
    mockProposalsApp((url) => {
      if (url.includes(`/knowledge-proposals/${PROPOSAL_ID}`)) {
        return jsonResponse(
          proposalDetail({
            status: "REJECTED",
            review: {
              reviewedById: "55555555-5555-4555-8555-555555555555",
              reviewedAt: "2026-07-23T13:00:00.000Z",
              rejectionReason: "Incorrect scope",
            },
          }),
        );
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);

    expect(await screen.findByText("Incorrect scope")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.getByText(/Reviewer id:/)).toBeInTheDocument();
    expect(screen.queryByText(/Unknown User/i)).not.toBeInTheDocument();
  });

  it("approves with expectedUpdatedAt from detail", async () => {
    const approveBodies: unknown[] = [];
    mockProposalsApp((url, init) => {
      if (
        url.includes(`/knowledge-proposals/${PROPOSAL_ID}/approve`) &&
        init?.method === "POST"
      ) {
        approveBodies.push(JSON.parse(String(init.body)));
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
            organizationId: TEST_ORG_ID,
            brainId: TEST_BRAIN_ID,
            sourceId: SOURCE_ID,
            knowledgeProposalId: PROPOSAL_ID,
            type: "FACT",
            status: "ACTIVE",
            title: "Annual pricing is fixed",
            content: "Pricing remains fixed for the fiscal year.",
            createdById: "user",
            createdAt: "2026-07-23T12:01:00.000Z",
            updatedAt: "2026-07-23T12:01:00.000Z",
          },
        });
      }
      if (url.includes(`/knowledge-proposals/${PROPOSAL_ID}`)) {
        return jsonResponse(
          approveBodies.length > 0
            ? proposalDetail({
                status: "APPROVED",
                review: {
                  reviewedById: "user",
                  reviewedAt: "2026-07-23T12:01:00.000Z",
                  rejectionReason: null,
                },
                updatedAt: "2026-07-23T12:01:00.000Z",
              })
            : proposalDetail(),
        );
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);
    await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve and create memory" }),
    );

    await waitFor(() => {
      expect(approveBodies).toEqual([{ expectedUpdatedAt: UPDATED_AT }]);
    });
    expect(
      await screen.findByRole("link", { name: "Open trusted Memory" }),
    ).toHaveAttribute(
      "href",
      `/brains/${TEST_BRAIN_ID}/memory/${"44444444-4444-4444-8444-444444444444"}`,
    );
  });

  it("rejects with required reason and exact body", async () => {
    const rejectBodies: unknown[] = [];
    mockProposalsApp((url, init) => {
      if (
        url.includes(`/knowledge-proposals/${PROPOSAL_ID}/reject`) &&
        init?.method === "POST"
      ) {
        rejectBodies.push(JSON.parse(String(init.body)));
        return jsonResponse({
          proposal: {
            id: PROPOSAL_ID,
            status: "REJECTED",
            reviewedById: "user",
            reviewedAt: "2026-07-23T12:01:00.000Z",
            updatedAt: "2026-07-23T12:01:00.000Z",
          },
        });
      }
      if (url.includes(`/knowledge-proposals/${PROPOSAL_ID}`)) {
        return jsonResponse(
          rejectBodies.length > 0
            ? proposalDetail({
                status: "REJECTED",
                review: {
                  reviewedById: "user",
                  reviewedAt: "2026-07-23T12:01:00.000Z",
                  rejectionReason: "Not accurate enough",
                },
              })
            : proposalDetail(),
        );
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);
    await userEvent.click(await screen.findByRole("button", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Rejection reason"),
      "Not accurate enough",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Reject proposal" }),
    );

    await waitFor(() => {
      expect(rejectBodies).toEqual([
        {
          expectedUpdatedAt: UPDATED_AT,
          reason: "Not accurate enough",
        },
      ]);
    });
  });

  it("handles concurrency conflict without auto-resubmit", async () => {
    let approveAttempts = 0;
    mockProposalsApp((url, init) => {
      if (
        url.includes(`/knowledge-proposals/${PROPOSAL_ID}/approve`) &&
        init?.method === "POST"
      ) {
        approveAttempts += 1;
        return jsonResponse(
          { message: "Knowledge proposal was modified concurrently" },
          409,
        );
      }
      if (url.includes(`/knowledge-proposals/${PROPOSAL_ID}`)) {
        return jsonResponse(
          approveAttempts > 0
            ? proposalDetail({
                status: "APPROVED",
                review: {
                  reviewedById: "other-user",
                  reviewedAt: "2026-07-23T12:05:00.000Z",
                  rejectionReason: null,
                },
                updatedAt: "2026-07-23T12:05:00.000Z",
              })
            : proposalDetail(),
        );
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);
    await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve and create memory" }),
    );

    expect(
      await screen.findByText(
        /This proposal changed while you were reviewing it/i,
      ),
    ).toBeInTheDocument();
    expect(approveAttempts).toBe(1);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    });
  });

  it("shows unavailable state for missing proposal", async () => {
    mockProposalsApp((url) => {
      if (url.includes(`/knowledge-proposals/${PROPOSAL_ID}`)) {
        return jsonResponse({ message: "Knowledge proposal not found" }, 404);
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);
    expect(
      await screen.findByRole("heading", { name: "Proposal unavailable" }),
    ).toBeInTheDocument();
  });
});
