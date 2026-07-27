export type BrainStatus = "ACTIVE" | "ARCHIVED";

/**
 * Effective Brain access for the authenticated actor.
 * ORGANIZATION_OWNER = org OWNER bypass (no BrainMembership required).
 * ADMIN | EDITOR | VIEWER = direct BrainMembership role.
 */
export type BrainAccessRole =
  | "ORGANIZATION_OWNER"
  | "ADMIN"
  | "EDITOR"
  | "VIEWER";

export type BrainListItem = {
  id: string;
  organizationId: string;
  name: string;
  status: BrainStatus;
  accessRole: BrainAccessRole;
  createdAt: string;
  updatedAt: string;
};

export type ListOrganizationBrainsResponse = {
  items: BrainListItem[];
};
