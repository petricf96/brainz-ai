import type {
  BrainDetail,
  BrainListItem,
  ListOrganizationBrainsResponse,
  ListOrganizationsResponse,
  OrganizationListItem,
} from "@brainz/contracts";
import { jsonResponse } from "@/test/auth-test-utils";

export const TEST_ORG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const TEST_ORG_B_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
export const TEST_BRAIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
export const TEST_BRAIN_B_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
export const TEST_BRAIN_OTHER_ORG_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
export const TEST_ARCHIVED_BRAIN_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

export function testOrganization(
  overrides?: Partial<OrganizationListItem>,
): OrganizationListItem {
  return {
    id: TEST_ORG_ID,
    name: "Acme Corp",
    status: "ACTIVE",
    membershipRole: "OWNER",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function testBrain(
  overrides?: Partial<BrainListItem>,
): BrainListItem {
  return {
    id: TEST_BRAIN_ID,
    organizationId: TEST_ORG_ID,
    name: "Product Brain",
    status: "ACTIVE",
    accessRole: "ORGANIZATION_OWNER",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function testBrainDetail(
  overrides?: Partial<BrainDetail>,
): BrainDetail {
  return {
    ...testBrain(),
    archivedAt: null,
    ...overrides,
  };
}

export function defaultWorkspaceResponses(options?: {
  organizations?: OrganizationListItem[];
  brainsByOrg?: Record<string, BrainListItem[]>;
  brainDetails?: Record<string, BrainDetail | "not-found">;
}): (url: string) => Response | null {
  const organizations = options?.organizations ?? [testOrganization()];
  const brainsByOrg = options?.brainsByOrg ?? {
    [TEST_ORG_ID]: [
      testBrain(),
      testBrain({
        id: TEST_BRAIN_B_ID,
        name: "Engineering Brain",
      }),
    ],
  };
  const brainDetails = options?.brainDetails ?? {};

  return (url: string) => {
    if (url.endsWith("/api/organizations") || url.includes("/api/organizations?")) {
      const body: ListOrganizationsResponse = { items: organizations };
      return jsonResponse(body);
    }

    const brainsMatch = url.match(
      /\/api\/organizations\/([^/]+)\/brains(?:\?|$)/,
    );
    if (brainsMatch) {
      const orgId = brainsMatch[1]!;
      const body: ListOrganizationBrainsResponse = {
        items: brainsByOrg[orgId] ?? [],
      };
      return jsonResponse(body);
    }

    const brainMatch = url.match(/\/api\/brains\/([^/?]+)(?:\?|$)/);
    if (
      brainMatch &&
      !url.includes("/sources") &&
      !url.includes("/proposals") &&
      !url.includes("/memories") &&
      !url.includes("/processing-runs")
    ) {
      const brainId = brainMatch[1]!;
      const detail = brainDetails[brainId];
      if (detail === "not-found") {
        return jsonResponse(
          { message: { code: "NOT_FOUND", message: "Not found" } },
          404,
        );
      }
      if (detail) {
        return jsonResponse(detail);
      }

      for (const items of Object.values(brainsByOrg)) {
        const listed = items.find((item) => item.id === brainId);
        if (listed) {
          return jsonResponse({
            ...listed,
            archivedAt: null,
          } satisfies BrainDetail);
        }
      }

      return jsonResponse(
        { message: { code: "NOT_FOUND", message: "Not found" } },
        404,
      );
    }

    return null;
  };
}

export function clearWorkspaceSelectionStorage(userId: string): void {
  window.localStorage.removeItem(`brainz.workspace-selection.v1.${userId}`);
}
