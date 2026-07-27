export type OrganizationStatus = "ACTIVE" | "ARCHIVED";

export type OrganizationRole = "OWNER" | "ADMIN" | "EDITOR" | "VIEWER";

export type OrganizationListItem = {
  id: string;
  name: string;
  status: OrganizationStatus;
  membershipRole: OrganizationRole;
  createdAt: string;
  updatedAt: string;
};

export type ListOrganizationsResponse = {
  items: OrganizationListItem[];
};
