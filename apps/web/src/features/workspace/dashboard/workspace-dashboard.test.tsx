import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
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

function mockAuthenticatedFetch(
  handler: (url: string) => Response | Promise<Response> | null,
) {
  const workspace = defaultWorkspaceResponses({
    organizations: [testOrganization({ name: "Ops Org" })],
    brainsByOrg: {
      [TEST_ORG_ID]: [testBrain({ id: TEST_BRAIN_ID, name: "Ops Brain" })],
    },
  });

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }
      const custom = await handler(url);
      if (custom) {
        return custom;
      }
      return workspace(url) ?? jsonResponse({}, 404);
    }),
  );
}

describe("Workspace Dashboard", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("renders workspace sections inside the authenticated shell", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals")) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      if (url.includes("/sources")) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return null;
    });

    renderApp("/home");

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Focused Brain:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Ops Org/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ops Brain/).length).toBeGreaterThan(0);
    expect(
      screen.getByRole("heading", { name: "Attention" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "In progress" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Recent sources" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Quick actions" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Workspace", hidden: true }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Nothing needs attention"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Nothing is being processed right now."),
    ).toBeInTheDocument();
  });

  it("does not query operational data before a Brain is resolved", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }
      if (url.includes("/api/organizations") && !url.includes("/brains")) {
        return new Promise<Response>(() => undefined);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/home");

    expect(
      await screen.findByLabelText("Loading workspace context"),
    ).toBeInTheDocument();

    const operational = fetchMock.mock.calls.filter(([request]) => {
      const url = String(request);
      return url.includes("/sources") || url.includes("/knowledge-proposals");
    });
    expect(operational).toHaveLength(0);
  });

  it("shows no-organization setup without operational failures", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.endsWith("/api/organizations") || url.includes("/api/organizations?")) {
        return jsonResponse({ items: [] });
      }
      if (url.includes("/sources") || url.includes("/knowledge-proposals")) {
        throw new Error("operational query should not run");
      }
      return null;
    });

    renderApp("/home");

    expect(
      await screen.findByText("No workspace available"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Attention unavailable")).not.toBeInTheDocument();
  });

  it("shows section skeletons while loading without removing the shell", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals") || url.includes("/sources")) {
        return new Promise(() => undefined);
      }
      return null;
    });

    renderApp("/home");

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Workspace", hidden: true }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByTestId("dashboard-section-skeleton").length,
    ).toBeGreaterThan(0);
  });

  it("populates attention with pending proposals and failed sources", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals")) {
        return jsonResponse({
          items: [
            {
              id: "proposal-1",
              type: "FACT",
              status: "PENDING_REVIEW",
              title: "Pricing decision",
              contentPreview: "Annual pricing is fixed.",
              confidence: 0.9,
              source: { id: "source-1", type: "PLAIN_TEXT", title: "Notes" },
              processingRun: {
                id: "run-1",
                attemptNumber: 1,
                provider: null,
                model: null,
              },
              createdAt: "2026-07-23T10:00:00.000Z",
              reviewedAt: null,
            },
          ],
          nextCursor: null,
        });
      }

      if (url.includes("processingStatus=FAILED")) {
        return jsonResponse({
          items: [
            {
              id: "source-failed",
              type: "PLAIN_TEXT",
              status: "ACTIVE",
              title: "Broken transcript",
              contentPreview: "…",
              submittedById: "user-1",
              createdAt: "2026-07-23T09:00:00.000Z",
              processing: {
                latestRunId: "run-2",
                status: "FAILED",
                trigger: "SOURCE_SUBMITTED",
                attemptNumber: 1,
                provider: null,
                model: null,
                proposalCount: 0,
                completedAt: null,
              },
            },
          ],
          nextCursor: null,
        });
      }

      if (url.includes("/sources")) {
        return jsonResponse({ items: [], nextCursor: null });
      }

      return null;
    });

    renderApp("/home");

    expect(await screen.findByText("Pricing decision")).toBeInTheDocument();
    expect(screen.getByText("Broken transcript")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("Pending review")).toBeInTheDocument();
  });

  it("keeps successful sections when one query fails", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals")) {
        return jsonResponse({
          items: [
            {
              id: "proposal-1",
              type: "FACT",
              status: "PENDING_REVIEW",
              title: "Still visible proposal",
              contentPreview: "…",
              confidence: null,
              source: { id: "source-1", type: "PLAIN_TEXT", title: null },
              processingRun: {
                id: "run-1",
                attemptNumber: 1,
                provider: null,
                model: null,
              },
              createdAt: "2026-07-23T10:00:00.000Z",
              reviewedAt: null,
            },
          ],
          nextCursor: null,
        });
      }

      if (url.includes("processingStatus=RUNNING")) {
        return jsonResponse(
          { message: { code: "FORBIDDEN", message: "denied" } },
          403,
        );
      }

      if (url.includes("/sources")) {
        return jsonResponse({ items: [], nextCursor: null });
      }

      return null;
    });

    renderApp("/home");

    expect(
      await screen.findByText("Still visible proposal"),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Could not load active processing."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("routes quick actions to brain feature pages", async () => {
    const user = userEvent.setup();
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals") || url.includes("/sources")) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return null;
    });

    renderApp("/home");
    await screen.findByRole("heading", { name: "Quick actions" });

    await user.click(screen.getByRole("link", { name: /Review Proposals/i }));

    expect(
      await screen.findByRole("heading", { name: "Knowledge Proposals" }),
    ).toBeInTheDocument();
  });

  it("keeps mobile navigation available from the shell", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals") || url.includes("/sources")) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return null;
    });

    renderApp("/home");
    await screen.findByRole("heading", { name: "Workspace" });

    expect(
      screen.getByRole("button", { name: "Open navigation", hidden: true }),
    ).toBeInTheDocument();

    const sidebar = screen.getByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    expect(
      within(sidebar).getByRole("link", { name: "Workspace", hidden: true }),
    ).toHaveAttribute("aria-current", "page");
  });
});
