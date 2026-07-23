export const ORGANIZATION_CREATED_V1 =
  "identity-organization.organization-created.v1" as const;

export type OrganizationCreatedV1Payload = {
  organizationId: string;
  ownerUserId: string;
  organizationName: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MAX_ORGANIZATION_NAME_LENGTH = 160;

export function parseOrganizationCreatedV1Payload(
  payload: unknown,
): OrganizationCreatedV1Payload {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("OrganizationCreated.v1 payload must be a non-null object");
  }

  const record = payload as Record<string, unknown>;
  const { organizationId, ownerUserId, organizationName } = record;

  if (typeof organizationId !== "string" || !UUID_PATTERN.test(organizationId)) {
    throw new Error("OrganizationCreated.v1 organizationId must be a valid UUID");
  }

  if (typeof ownerUserId !== "string" || !UUID_PATTERN.test(ownerUserId)) {
    throw new Error("OrganizationCreated.v1 ownerUserId must be a valid UUID");
  }

  if (
    typeof organizationName !== "string" ||
    organizationName.trim().length === 0 ||
    organizationName.length > MAX_ORGANIZATION_NAME_LENGTH
  ) {
    throw new Error(
      "OrganizationCreated.v1 organizationName must be a non-empty string up to 160 characters",
    );
  }

  return {
    organizationId,
    ownerUserId,
    organizationName,
  };
}
