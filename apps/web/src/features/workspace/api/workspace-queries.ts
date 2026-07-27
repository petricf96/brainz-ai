import { queryOptions } from "@tanstack/react-query";
import {
  getBrainRequest,
  listOrganizationBrainsRequest,
  listOrganizationsRequest,
} from "@/api/workspace/workspace-api";
import { workspaceQueryKeys } from "@/features/workspace/api/workspace-query-keys";

export function organizationsQueryOptions(enabled = true) {
  return queryOptions({
    queryKey: workspaceQueryKeys.organizations(),
    queryFn: ({ signal }) => listOrganizationsRequest({ signal }),
    enabled,
  });
}

export function organizationBrainsQueryOptions(
  organizationId: string | null,
  enabled = true,
) {
  const id = organizationId ?? "";
  return queryOptions({
    queryKey: workspaceQueryKeys.brains(id),
    queryFn: ({ signal }) => listOrganizationBrainsRequest(id, { signal }),
    enabled: Boolean(organizationId) && enabled,
  });
}

export function brainDetailQueryOptions(brainId: string | null, enabled = true) {
  const id = brainId ?? "";
  return queryOptions({
    queryKey: workspaceQueryKeys.brain(id),
    queryFn: ({ signal }) => getBrainRequest(id, { signal }),
    enabled: Boolean(brainId) && enabled,
  });
}
