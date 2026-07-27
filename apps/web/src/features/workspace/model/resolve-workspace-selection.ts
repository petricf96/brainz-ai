import type {
  BrainListItem,
  OrganizationListItem,
} from "@brainz/contracts";

export type OrganizationResolution = {
  organizationId: string | null;
  /** True when the previously stored org is gone or there are no orgs. */
  shouldClearBrain: boolean;
};

/**
 * Deterministic Organization selection against trusted accessible list.
 * Backend order is authoritative for the fallback.
 */
export function resolveOrganizationSelection(
  organizations: readonly OrganizationListItem[],
  storedOrganizationId: string | null,
): OrganizationResolution {
  if (organizations.length === 0) {
    return { organizationId: null, shouldClearBrain: true };
  }

  if (
    storedOrganizationId &&
    organizations.some((org) => org.id === storedOrganizationId)
  ) {
    return { organizationId: storedOrganizationId, shouldClearBrain: false };
  }

  return {
    organizationId: organizations[0]?.id ?? null,
    shouldClearBrain: true,
  };
}

/**
 * Deterministic Brain selection for the selected Organization.
 * List items are ACTIVE-only from the backend.
 */
export function resolveBrainSelection(
  brains: readonly BrainListItem[],
  selectedOrganizationId: string,
  storedBrainId: string | null,
): string | null {
  if (brains.length === 0) {
    return null;
  }

  const inOrg = brains.filter(
    (brain) => brain.organizationId === selectedOrganizationId,
  );

  if (inOrg.length === 0) {
    return null;
  }

  if (
    storedBrainId &&
    inOrg.some((brain) => brain.id === storedBrainId)
  ) {
    return storedBrainId;
  }

  return inOrg[0]?.id ?? null;
}

export function findOrganization(
  organizations: readonly OrganizationListItem[],
  organizationId: string | null,
): OrganizationListItem | null {
  if (!organizationId) {
    return null;
  }

  return organizations.find((org) => org.id === organizationId) ?? null;
}

export function findBrain(
  brains: readonly BrainListItem[],
  brainId: string | null,
): BrainListItem | null {
  if (!brainId) {
    return null;
  }

  return brains.find((brain) => brain.id === brainId) ?? null;
}
