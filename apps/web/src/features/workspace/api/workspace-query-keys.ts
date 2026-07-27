export const workspaceQueryKeys = {
  all: ["workspace"] as const,
  organizations: () => [...workspaceQueryKeys.all, "organizations"] as const,
  organization: (organizationId: string) =>
    [...workspaceQueryKeys.all, "organization", organizationId] as const,
  brains: (organizationId: string) =>
    [...workspaceQueryKeys.all, "brains", organizationId] as const,
  brain: (brainId: string) =>
    [...workspaceQueryKeys.all, "brain", brainId] as const,
};
