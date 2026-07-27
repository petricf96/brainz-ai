import type {
  GetBrainResponse,
  ListOrganizationBrainsResponse,
  ListOrganizationsResponse,
} from "@brainz/contracts";
import { httpRequest } from "@/api/client/http-client";

export async function listOrganizationsRequest(options?: {
  signal?: AbortSignal;
}): Promise<ListOrganizationsResponse> {
  return httpRequest<ListOrganizationsResponse>("/api/organizations", {
    method: "GET",
    signal: options?.signal,
  });
}

export async function listOrganizationBrainsRequest(
  organizationId: string,
  options?: { signal?: AbortSignal },
): Promise<ListOrganizationBrainsResponse> {
  return httpRequest<ListOrganizationBrainsResponse>(
    `/api/organizations/${organizationId}/brains`,
    {
      method: "GET",
      signal: options?.signal,
    },
  );
}

export async function getBrainRequest(
  brainId: string,
  options?: { signal?: AbortSignal },
): Promise<GetBrainResponse> {
  return httpRequest<GetBrainResponse>(`/api/brains/${brainId}`, {
    method: "GET",
    signal: options?.signal,
  });
}
