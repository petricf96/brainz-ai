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

const MEMORY_ID = "11111111-1111-4111-8111-111111111111";
const SOURCE_ID = "22222222-2222-4222-8222-222222222222";
const PROPOSAL_ID = "33333333-3333-4333-8333-333333333333";

function memoryListItem(overrides?: Record<string, unknown>) {
  return {
    id: MEMORY_ID,
    type: "FACT",
    status: "ACTIVE",
    title: "Annual pricing is fixed",
    contentPreview: "Pricing remains fixed for the fiscal year…",
    provenance: {
      sourceId: SOURCE_ID,
      knowledgeProposalId: PROPOSAL_ID,
      createdById: "55555555-5555-4555-8555-555555555555",
    },
    createdAt: "2026-07-23T10:00:00.000Z",
    updatedAt: "2026-07-23T10:00:00.000Z",
    ...overrides,
  };
}

function memoryDetail(overrides?: Record<string, unknown>) {
  return {
    id: MEMORY_ID,
    organizationId: TEST_ORG_ID,
    brainId: TEST_BRAIN_ID,
    type: "FACT",
    status: "ACTIVE",
    title: "Annual pricing is fixed",
    content: "Pricing remains fixed for the fiscal year.",
    source: {
      id: SOURCE_ID,
      type: "PLAIN_TEXT",
      title: "Pricing notes",
      createdAt: "2026-07-23T09:00:00.000Z",
    },
    proposal: {
      id: PROPOSAL_ID,
      type: "FACT",
      title: "Annual pricing is fixed",
      confidence: null,
      reviewedById: "55555555-5555-4555-8555-555555555555",
      reviewedAt: "2026-07-23T10:00:00.000Z",
    },
    createdById: "55555555-5555-4555-8555-555555555555",
    createdAt: "2026-07-23T10:00:00.000Z",
    updatedAt: "2026-07-23T10:00:00.000Z",
    ...overrides,
  };
}

function mockMemoriesApp(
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
      const custom = handler?.(url, init);
      if (custom) {
        return custom;
      }
      return workspace(url) ?? jsonResponse({}, 404);
    }),
  );
}

describe("Memories feature", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("renders memory list rows from API data", async () => {
    mockMemoriesApp((url) => {
      if (
        url.includes(`/api/brains/${TEST_BRAIN_ID}/memories`) &&
        !url.includes(MEMORY_ID)
      ) {
        return jsonResponse({
          items: [memoryListItem()],
          nextCursor: null,
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/memory`);

    expect(
      await screen.findByRole("heading", { name: "Memory" }),
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText("Annual pricing is fixed")).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
    expect(screen.getAllByText("View Source").length).toBeGreaterThan(0);
  });

  it("shows calm empty active Memory state", async () => {
    mockMemoriesApp((url) => {
      if (url.includes(`/api/brains/${TEST_BRAIN_ID}/memories`)) {
        return jsonResponse({ items: [], nextCursor: null });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/memory`);

    expect(
      await screen.findByText(
        "No trusted Memory has been created in this Brain yet.",
      ),
    ).toBeInTheDocument();
  });

  it("loads more and preserves rows on next-page error", async () => {
    mockMemoriesApp((url) => {
      if (
        url.includes(`/api/brains/${TEST_BRAIN_ID}/memories`) &&
        !url.includes(MEMORY_ID)
      ) {
        if (url.includes("cursor=")) {
          return jsonResponse(
            { message: { code: "FORBIDDEN", message: "denied" } },
            403,
          );
        }
        return jsonResponse({
          items: [memoryListItem()],
          nextCursor: "cursor-2",
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/memory`);
    expect(
      (await screen.findAllByText("Annual pricing is fixed")).length,
    ).toBeGreaterThan(0);

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(
      await screen.findByText("Could not load more Memory."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Annual pricing is fixed").length).toBeGreaterThan(
      0,
    );
  });

  it("opens memory detail with content and provenance", async () => {
    mockMemoriesApp((url) => {
      if (url.includes(`/memories/${MEMORY_ID}`)) {
        return jsonResponse(memoryDetail());
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/memory/${MEMORY_ID}`);

    expect(
      await screen.findByRole("heading", { name: "Annual pricing is fixed" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Memory content")).toBeInTheDocument();
    expect(
      screen.getByText("Pricing remains fixed for the fiscal year."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pricing notes" })).toHaveAttribute(
      "href",
      `/brains/${TEST_BRAIN_ID}/sources/${SOURCE_ID}`,
    );
    const proposalLinks = screen.getAllByRole("link", {
      name: "Annual pricing is fixed",
    });
    expect(
      proposalLinks.some(
        (link) =>
          link.getAttribute("href") ===
          `/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`,
      ),
    ).toBe(true);
  });

  it("shows archived Memory as readable historical state", async () => {
    mockMemoriesApp((url) => {
      if (url.includes(`/memories/${MEMORY_ID}`)) {
        return jsonResponse(memoryDetail({ status: "ARCHIVED" }));
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/memory/${MEMORY_ID}`);

    expect(await screen.findByText("Archived")).toBeInTheDocument();
    expect(
      screen.getByText(/retained for historical context/i),
    ).toBeInTheDocument();
  });

  it("shows unavailable state for missing Memory", async () => {
    mockMemoriesApp((url) => {
      if (url.includes(`/memories/${MEMORY_ID}`)) {
        return jsonResponse({ message: "Memory not found" }, 404);
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/memory/${MEMORY_ID}`);
    expect(
      await screen.findByRole("heading", { name: "Memory unavailable" }),
    ).toBeInTheDocument();
  });
});

describe("Proposal approve to Memory navigation", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("offers Open trusted Memory after approve without seeding detail cache", async () => {
    const UPDATED_AT = "2026-07-23T12:00:00.000Z";
    let approved = false;

    mockMemoriesApp((url, init) => {
      if (
        url.includes(`/knowledge-proposals/${PROPOSAL_ID}/approve`) &&
        init?.method === "POST"
      ) {
        approved = true;
        return jsonResponse({
          proposal: {
            id: PROPOSAL_ID,
            status: "APPROVED",
            reviewedById: "user",
            reviewedAt: "2026-07-23T12:01:00.000Z",
            updatedAt: "2026-07-23T12:01:00.000Z",
          },
          memory: {
            id: MEMORY_ID,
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
        return jsonResponse({
          id: PROPOSAL_ID,
          organizationId: TEST_ORG_ID,
          brainId: TEST_BRAIN_ID,
          type: "FACT",
          status: approved ? "APPROVED" : "PENDING_REVIEW",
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
            id: "66666666-6666-4666-8666-666666666666",
            attemptNumber: 1,
            trigger: "SOURCE_SUBMITTED",
            provider: null,
            model: null,
            createdAt: "2026-07-23T09:30:00.000Z",
            completedAt: "2026-07-23T09:35:00.000Z",
          },
          review: approved
            ? {
                reviewedById: "user",
                reviewedAt: "2026-07-23T12:01:00.000Z",
                rejectionReason: null,
              }
            : {
                reviewedById: null,
                reviewedAt: null,
                rejectionReason: null,
              },
          createdAt: "2026-07-23T10:00:00.000Z",
          updatedAt: UPDATED_AT,
        });
      }
      return null;
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/proposals/${PROPOSAL_ID}`);
    await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve and create memory" }),
    );

    const openLink = await screen.findByRole("link", {
      name: "Open trusted Memory",
    });
    expect(openLink).toHaveAttribute(
      "href",
      `/brains/${TEST_BRAIN_ID}/memory/${MEMORY_ID}`,
    );

    await waitFor(() => {
      expect(approved).toBe(true);
    });
  });
});
