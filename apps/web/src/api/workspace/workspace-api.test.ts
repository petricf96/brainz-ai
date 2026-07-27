import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getBrainRequest,
  listOrganizationBrainsRequest,
  listOrganizationsRequest,
} from "@/api/workspace/workspace-api";
import { jsonResponse, resetAuthTestState, seedAccessToken } from "@/test/auth-test-utils";
import {
  defaultWorkspaceResponses,
  TEST_BRAIN_ID,
  TEST_ORG_ID,
  testBrain,
  testOrganization,
} from "@/test/workspace-test-utils";

describe("workspace-api", () => {
  beforeEach(() => {
    resetAuthTestState();
    seedAccessToken();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("calls the organizations endpoint with AbortSignal", async () => {
    const workspace = defaultWorkspaceResponses();
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = String(input);
        return workspace(url) ?? jsonResponse({}, 404);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const controller = new AbortController();
    const result = await listOrganizationsRequest({ signal: controller.signal });

    expect(result.items[0]?.name).toBe("Acme Corp");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/organizations");
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.signal).toBe(controller.signal);
  });

  it("lists brains for an organization", async () => {
    const workspace = defaultWorkspaceResponses({
      brainsByOrg: {
        [TEST_ORG_ID]: [testBrain()],
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        return workspace(String(input)) ?? jsonResponse({}, 404);
      }),
    );

    const result = await listOrganizationBrainsRequest(TEST_ORG_ID);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.id).toBe(TEST_BRAIN_ID);
  });

  it("gets brain detail", async () => {
    const workspace = defaultWorkspaceResponses({
      organizations: [testOrganization()],
      brainsByOrg: { [TEST_ORG_ID]: [testBrain()] },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        return workspace(String(input)) ?? jsonResponse({}, 404);
      }),
    );

    const result = await getBrainRequest(TEST_BRAIN_ID);
    expect(result.name).toBe("Product Brain");
    expect(result.archivedAt).toBeNull();
  });
});
