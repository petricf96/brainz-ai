import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "@/test/render-app";
import {
  authTokensResponse,
  jsonResponse,
  resetAuthTestState,
  testUser,
} from "@/test/auth-test-utils";
import {
  defaultWorkspaceResponses,
  TEST_ARCHIVED_BRAIN_ID,
  TEST_BRAIN_B_ID,
  TEST_BRAIN_ID,
  TEST_BRAIN_OTHER_ORG_ID,
  TEST_ORG_B_ID,
  TEST_ORG_ID,
  testBrain,
  testBrainDetail,
  testOrganization,
} from "@/test/workspace-test-utils";
import { writeWorkspaceSelection } from "@/features/workspace/model/workspace-selection-storage";

function mockWorkspaceFetch(
  options?: Parameters<typeof defaultWorkspaceResponses>[0],
) {
  const workspace = defaultWorkspaceResponses(options);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }
      if (url.includes("/sources") || url.includes("/knowledge-proposals")) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return workspace(url) ?? jsonResponse({}, 404);
    }),
  );
}

describe("workspace context integration", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("renders real organization and brain names without fixtures", async () => {
    mockWorkspaceFetch();
    renderApp("/home");

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();

    const sidebar = screen.getByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    expect(await within(sidebar).findByText("Acme Corp")).toBeInTheDocument();
    expect(
      await within(sidebar).findByText("Product Brain"),
    ).toBeInTheDocument();
    expect(
      within(sidebar).getByText("Engineering Brain"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Fixture Organization")).not.toBeInTheDocument();
  });

  it("preserves the current brain feature when switching brains", async () => {
    const user = userEvent.setup();
    mockWorkspaceFetch();
    renderApp(`/brains/${TEST_BRAIN_ID}/sources`);

    expect(
      await screen.findByRole("heading", { name: "Sources" }),
    ).toBeInTheDocument();

    const sidebar = screen.getByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    await user.click(
      within(sidebar).getByRole("link", {
        name: "Engineering Brain",
        hidden: true,
      }),
    );

    expect(
      await screen.findByRole("heading", { name: "Sources" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        within(sidebar).getByRole("link", {
          name: "Engineering Brain",
          hidden: true,
        }),
      ).toHaveAttribute("aria-current", "page");
    });
  });

  it("switches organization and loads that organization's brains", async () => {
    const user = userEvent.setup();
    mockWorkspaceFetch({
      organizations: [
        testOrganization(),
        testOrganization({ id: TEST_ORG_B_ID, name: "Beta Org" }),
      ],
      brainsByOrg: {
        [TEST_ORG_ID]: [testBrain()],
        [TEST_ORG_B_ID]: [
          testBrain({
            id: TEST_BRAIN_OTHER_ORG_ID,
            organizationId: TEST_ORG_B_ID,
            name: "Beta Brain",
          }),
        ],
      },
    });

    renderApp("/home");
    const sidebar = await screen.findByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    expect(await within(sidebar).findByText("Acme Corp")).toBeInTheDocument();
    await user.click(
      within(sidebar).getByRole("button", {
        name: /Organization: Acme Corp/i,
        hidden: true,
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: /Beta Org/i }));

    expect(await within(sidebar).findByText("Beta Brain")).toBeInTheDocument();
    expect(
      within(sidebar).queryByText("Product Brain"),
    ).not.toBeInTheDocument();
  });

  it("synchronizes selection from a brain in another accessible organization", async () => {
    mockWorkspaceFetch({
      organizations: [
        testOrganization(),
        testOrganization({ id: TEST_ORG_B_ID, name: "Beta Org" }),
      ],
      brainsByOrg: {
        [TEST_ORG_ID]: [testBrain()],
        [TEST_ORG_B_ID]: [
          testBrain({
            id: TEST_BRAIN_OTHER_ORG_ID,
            organizationId: TEST_ORG_B_ID,
            name: "Beta Brain",
          }),
        ],
      },
    });

    renderApp(`/brains/${TEST_BRAIN_OTHER_ORG_ID}/overview`);

    expect(
      await screen.findByRole("heading", { name: "Overview" }),
    ).toBeInTheDocument();
    const sidebar = screen.getByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    expect(await within(sidebar).findByText("Beta Org")).toBeInTheDocument();
    expect(await within(sidebar).findByText("Beta Brain")).toBeInTheDocument();
  });

  it("shows unavailable state for inaccessible brains without looping", async () => {
    const missingId = "99999999-9999-4999-8999-999999999999";
    mockWorkspaceFetch({
      brainDetails: {
        [missingId]: "not-found",
      },
    });

    renderApp(`/brains/${missingId}/sources`);

    expect(
      await screen.findByRole("heading", { name: "Brain unavailable" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Sources" }),
    ).not.toBeInTheDocument();
  });

  it("shows archived overview and does not select archived brains into the switcher", async () => {
    mockWorkspaceFetch({
      brainDetails: {
        [TEST_ARCHIVED_BRAIN_ID]: testBrainDetail({
          id: TEST_ARCHIVED_BRAIN_ID,
          name: "Legacy Brain",
          status: "ARCHIVED",
          archivedAt: "2026-07-01T00:00:00.000Z",
        }),
      },
    });

    renderApp(`/brains/${TEST_ARCHIVED_BRAIN_ID}/overview`);

    expect(
      await screen.findByRole("heading", { name: "Legacy Brain" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/This Brain is archived/i),
    ).toBeInTheDocument();

    const sidebar = screen.getByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    expect(
      within(sidebar).queryByRole("link", {
        name: "Legacy Brain",
        hidden: true,
      }),
    ).not.toBeInTheDocument();
  });

  it("validates persisted ids and falls back when stored access is gone", async () => {
    writeWorkspaceSelection(testUser.id, {
      organizationId: "00000000-0000-0000-0000-000000000000",
      brainId: "00000000-0000-0000-0000-000000000001",
    });
    mockWorkspaceFetch();

    renderApp("/home");

    const sidebar = await screen.findByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    expect(await within(sidebar).findByText("Acme Corp")).toBeInTheDocument();
    expect(
      await within(sidebar).findByText("Product Brain"),
    ).toBeInTheDocument();
  });

  it("clears workspace preference on logout", async () => {
    const user = userEvent.setup();
    writeWorkspaceSelection(testUser.id, {
      organizationId: TEST_ORG_ID,
      brainId: TEST_BRAIN_B_ID,
    });
    mockWorkspaceFetch();

    renderApp("/home");

    const sidebar = await screen.findByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    expect(await within(sidebar).findByText("Acme Corp")).toBeInTheDocument();
    expect(
      await within(sidebar).findByText("Engineering Brain"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: `Account menu for ${testUser.displayName}`,
        hidden: true,
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Sign out" }));

    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(
      window.localStorage.getItem(
        `brainz.workspace-selection.v1.${testUser.id}`,
      ),
    ).toBeNull();
  });
});
