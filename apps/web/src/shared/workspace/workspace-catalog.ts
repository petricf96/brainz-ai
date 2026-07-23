import type {
  ShellBrain,
  ShellOrganization,
} from "@/shared/types/shell-navigation";

/**
 * Workspace catalog port.
 *
 * Org/Brain list APIs do not exist yet. Until they do:
 * - production builds use an empty catalog (no fake Acme/Product data)
 * - development/test may use fixtures for shell chrome only
 *
 * Fixtures must never be presented as authenticated server truth.
 */
export type WorkspaceCatalogSource = "empty" | "fixtures";

export type WorkspaceCatalog = {
  source: WorkspaceCatalogSource;
  organization: ShellOrganization | null;
  brains: readonly ShellBrain[];
  defaultBrainId: string | null;
};

export const EMPTY_WORKSPACE_CATALOG: WorkspaceCatalog = {
  source: "empty",
  organization: null,
  brains: [],
  defaultBrainId: null,
};

/**
 * Development-only shell fixtures. IDs are intentionally not API UUIDs so
 * dashboard queries do not pretend these Brains exist on the backend.
 */
export const FIXTURE_WORKSPACE_CATALOG: WorkspaceCatalog = {
  source: "fixtures",
  organization: {
    id: "fixture-org",
    name: "Fixture Organization",
    initials: "FO",
  },
  brains: [
    { id: "fixture-brain-product", name: "Product Brain" },
    { id: "fixture-brain-engineering", name: "Engineering Brain" },
    { id: "fixture-brain-support", name: "Customer Support Brain" },
  ],
  defaultBrainId: "fixture-brain-product",
};

function shouldUseFixtures(): boolean {
  const flag = import.meta.env.VITE_WORKSPACE_FIXTURES;

  if (flag === "true") {
    return true;
  }

  if (flag === "false") {
    return false;
  }

  // Default: fixtures in Vite dev and Vitest only — never in production builds.
  return import.meta.env.DEV || import.meta.env.MODE === "test";
}

let catalogOverride: WorkspaceCatalog | null = null;

export function getWorkspaceCatalog(): WorkspaceCatalog {
  if (catalogOverride) {
    return catalogOverride;
  }

  return shouldUseFixtures()
    ? FIXTURE_WORKSPACE_CATALOG
    : EMPTY_WORKSPACE_CATALOG;
}

/** Test helper — reset in afterEach. */
export function setWorkspaceCatalogForTests(
  catalog: WorkspaceCatalog | null,
): void {
  catalogOverride = catalog;
}
