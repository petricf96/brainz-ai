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
  FIXTURE_WORKSPACE_CATALOG,
  setWorkspaceCatalogForTests,
} from "@/shared/workspace/workspace-catalog";

const QUERY_BRAIN_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

function mockAuthenticatedFetch(
  handler: (url: string) => Response | Promise<Response>,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }
      return handler(url);
    }),
  );
}

describe("Workspace Dashboard", () => {
  beforeEach(() => {
    resetAuthTestState();
    vi.stubEnv("VITE_DASHBOARD_BRAIN_ID", QUERY_BRAIN_ID);
    setWorkspaceCatalogForTests({
      ...FIXTURE_WORKSPACE_CATALOG,
      brains: [
        { id: QUERY_BRAIN_ID, name: "Ops Brain" },
        ...FIXTURE_WORKSPACE_CATALOG.brains,
      ],
      defaultBrainId: QUERY_BRAIN_ID,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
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
      return jsonResponse({}, 404);
    });

    renderApp("/home");

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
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

  it("shows section skeletons while loading without removing the shell", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals") || url.includes("/sources")) {
        return new Promise(() => undefined);
      }
      return jsonResponse({}, 404);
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

      return jsonResponse({}, 404);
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

      return jsonResponse({}, 404);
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
      return jsonResponse({}, 404);
    });

    renderApp("/home");
    await screen.findByRole("heading", { name: "Quick actions" });

    await user.click(screen.getByRole("link", { name: /Review Proposals/i }));

    expect(
      await screen.findByRole("heading", { name: "Proposals" }),
    ).toBeInTheDocument();
  });

  it("keeps mobile navigation available from the shell", async () => {
    mockAuthenticatedFetch((url) => {
      if (url.includes("/knowledge-proposals") || url.includes("/sources")) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return jsonResponse({}, 404);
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
