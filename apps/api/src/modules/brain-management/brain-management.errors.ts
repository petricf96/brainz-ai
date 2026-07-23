export class OrganizationNotFoundError extends Error {
  constructor() {
    super("Organization not found");
    this.name = "OrganizationNotFoundError";
  }
}

export class OrganizationArchivedError extends Error {
  constructor() {
    super("Cannot create a brain for an archived organization");
    this.name = "OrganizationArchivedError";
  }
}

export class OrganizationMembershipRequiredError extends Error {
  constructor() {
    super("User is not a member of the organization");
    this.name = "OrganizationMembershipRequiredError";
  }
}

export class InsufficientOrganizationRoleError extends Error {
  constructor() {
    super("User does not have permission to create a brain");
    this.name = "InsufficientOrganizationRoleError";
  }
}
