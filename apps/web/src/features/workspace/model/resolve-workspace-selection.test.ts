import { describe, expect, it } from "vitest";
import {
  findBrain,
  resolveBrainSelection,
  resolveOrganizationSelection,
} from "@/features/workspace/model/resolve-workspace-selection";
import {
  rewriteBrainScopedPath,
  parseBrainRoute,
} from "@/features/workspace/model/brain-route";
import {
  readWorkspaceSelection,
  workspaceSelectionStorageKey,
  writeWorkspaceSelection,
  clearWorkspaceSelection,
} from "@/features/workspace/model/workspace-selection-storage";
import { workspaceQueryKeys } from "@/features/workspace/api/workspace-query-keys";
import {
  TEST_BRAIN_B_ID,
  TEST_BRAIN_ID,
  TEST_ORG_B_ID,
  TEST_ORG_ID,
  testBrain,
  testOrganization,
} from "@/test/workspace-test-utils";
import { testUser } from "@/test/auth-test-utils";

describe("workspaceQueryKeys", () => {
  it("builds stable scoped keys", () => {
    expect(workspaceQueryKeys.organizations()).toEqual([
      "workspace",
      "organizations",
    ]);
    expect(workspaceQueryKeys.brains(TEST_ORG_ID)).toEqual([
      "workspace",
      "brains",
      TEST_ORG_ID,
    ]);
    expect(workspaceQueryKeys.brain(TEST_BRAIN_ID)).toEqual([
      "workspace",
      "brain",
      TEST_BRAIN_ID,
    ]);
  });
});

describe("resolveOrganizationSelection", () => {
  const orgs = [
    testOrganization(),
    testOrganization({ id: TEST_ORG_B_ID, name: "Beta" }),
  ];

  it("keeps a valid stored organization", () => {
    expect(resolveOrganizationSelection(orgs, TEST_ORG_B_ID)).toEqual({
      organizationId: TEST_ORG_B_ID,
      shouldClearBrain: false,
    });
  });

  it("falls back to the first backend-ordered organization", () => {
    expect(resolveOrganizationSelection(orgs, "missing")).toEqual({
      organizationId: TEST_ORG_ID,
      shouldClearBrain: true,
    });
  });

  it("clears selection when there are no organizations", () => {
    expect(resolveOrganizationSelection([], TEST_ORG_ID)).toEqual({
      organizationId: null,
      shouldClearBrain: true,
    });
  });
});

describe("resolveBrainSelection", () => {
  const brains = [
    testBrain(),
    testBrain({ id: TEST_BRAIN_B_ID, name: "Engineering Brain" }),
    testBrain({
      id: "other-org-brain",
      organizationId: TEST_ORG_B_ID,
      name: "Other",
    }),
  ];

  it("keeps a valid brain for the selected organization", () => {
    expect(
      resolveBrainSelection(brains, TEST_ORG_ID, TEST_BRAIN_B_ID),
    ).toBe(TEST_BRAIN_B_ID);
  });

  it("falls back to the first brain in the organization", () => {
    expect(resolveBrainSelection(brains, TEST_ORG_ID, "missing")).toBe(
      TEST_BRAIN_ID,
    );
  });

  it("does not select a brain from another organization", () => {
    expect(
      resolveBrainSelection(brains, TEST_ORG_ID, "other-org-brain"),
    ).toBe(TEST_BRAIN_ID);
  });

  it("returns null when there are no brains", () => {
    expect(resolveBrainSelection([], TEST_ORG_ID, TEST_BRAIN_ID)).toBeNull();
  });

  it("findBrain only returns matching ids", () => {
    expect(findBrain(brains, TEST_BRAIN_ID)?.name).toBe("Product Brain");
    expect(findBrain(brains, "missing")).toBeNull();
  });
});

describe("brain route mapping", () => {
  it("rewrites brain-scoped paths and ignores others", () => {
    expect(
      rewriteBrainScopedPath(`/brains/${TEST_BRAIN_ID}/sources`, TEST_BRAIN_B_ID),
    ).toBe(`/brains/${TEST_BRAIN_B_ID}/sources`);
    expect(rewriteBrainScopedPath("/home", TEST_BRAIN_B_ID)).toBeNull();
    expect(parseBrainRoute(`/brains/${TEST_BRAIN_ID}/proposals`)).toEqual({
      brainId: TEST_BRAIN_ID,
      feature: "proposals",
    });
    expect(
      rewriteBrainScopedPath(
        `/brains/${TEST_BRAIN_ID}/proposals/11111111-1111-4111-8111-111111111111`,
        TEST_BRAIN_B_ID,
      ),
    ).toBe(`/brains/${TEST_BRAIN_B_ID}/proposals`);
    expect(
      rewriteBrainScopedPath(
        `/brains/${TEST_BRAIN_ID}/memory/11111111-1111-4111-8111-111111111111`,
        TEST_BRAIN_B_ID,
      ),
    ).toBe(`/brains/${TEST_BRAIN_B_ID}/memory`);
  });
});

describe("workspace selection persistence", () => {
  it("persists ids only and scopes by user id", () => {
    const key = workspaceSelectionStorageKey(testUser.id);
    writeWorkspaceSelection(testUser.id, {
      organizationId: TEST_ORG_ID,
      brainId: TEST_BRAIN_ID,
    });

    const stored = JSON.parse(window.localStorage.getItem(key) ?? "{}") as Record<
      string,
      unknown
    >;
    expect(Object.keys(stored).sort()).toEqual(["brainId", "organizationId"]);
    expect(readWorkspaceSelection(testUser.id)).toEqual({
      organizationId: TEST_ORG_ID,
      brainId: TEST_BRAIN_ID,
    });

    clearWorkspaceSelection(testUser.id);
    expect(readWorkspaceSelection(testUser.id)).toEqual({
      organizationId: null,
      brainId: null,
    });
  });

  it("tolerates malformed storage", () => {
    window.localStorage.setItem(
      workspaceSelectionStorageKey(testUser.id),
      "{not-json",
    );
    expect(readWorkspaceSelection(testUser.id)).toEqual({
      organizationId: null,
      brainId: null,
    });
  });
});
