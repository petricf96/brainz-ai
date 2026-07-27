import type {
  BrainListItem,
  OrganizationListItem,
} from "@brainz/contracts";
import type { ApiError } from "@/api/errors/api-error";

export type WorkspaceState =
  | { status: "loading-organizations" }
  | { status: "organizations-error"; error: ApiError }
  | { status: "no-organizations" }
  | {
      status: "loading-brains";
      organization: OrganizationListItem;
    }
  | {
      status: "brains-error";
      organization: OrganizationListItem;
      error: ApiError;
    }
  | {
      status: "no-brains";
      organization: OrganizationListItem;
    }
  | {
      status: "ready";
      organization: OrganizationListItem;
      brain: BrainListItem;
    };

export function isWorkspaceReady(
  state: WorkspaceState,
): state is Extract<WorkspaceState, { status: "ready" }> {
  return state.status === "ready";
}
