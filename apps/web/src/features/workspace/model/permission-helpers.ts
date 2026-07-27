import type { BrainAccessRole, OrganizationRole } from "@brainz/contracts";

export function canAdministerOrganization(
  membershipRole: OrganizationRole,
): boolean {
  return membershipRole === "OWNER" || membershipRole === "ADMIN";
}

export function canEditBrain(accessRole: BrainAccessRole): boolean {
  return (
    accessRole === "ORGANIZATION_OWNER" ||
    accessRole === "ADMIN" ||
    accessRole === "EDITOR"
  );
}

export function organizationRoleLabel(role: OrganizationRole): string {
  switch (role) {
    case "OWNER":
      return "Owner";
    case "ADMIN":
      return "Admin";
    case "EDITOR":
      return "Editor";
    case "VIEWER":
      return "Viewer";
  }
}

export function brainAccessRoleLabel(role: BrainAccessRole): string {
  switch (role) {
    case "ORGANIZATION_OWNER":
      return "Org owner";
    case "ADMIN":
      return "Admin";
    case "EDITOR":
      return "Editor";
    case "VIEWER":
      return "Viewer";
  }
}

export function organizationInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "OR";
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}
