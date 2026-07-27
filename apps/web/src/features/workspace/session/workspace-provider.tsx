import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import type {
  BrainListItem,
  OrganizationListItem,
} from "@brainz/contracts";
import { ApiError, isApiError } from "@/api/errors/api-error";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import {
  brainDetailQueryOptions,
  organizationBrainsQueryOptions,
  organizationsQueryOptions,
} from "@/features/workspace/api/workspace-queries";
import {
  isOperationalBrainFeature,
  parseBrainRoute,
  rewriteBrainScopedPath,
} from "@/features/workspace/model/brain-route";
import {
  findBrain,
  findOrganization,
  resolveBrainSelection,
  resolveOrganizationSelection,
} from "@/features/workspace/model/resolve-workspace-selection";
import {
  clearWorkspaceSelection,
  readWorkspaceSelection,
  writeWorkspaceSelection,
  type WorkspaceSelectionIds,
} from "@/features/workspace/model/workspace-selection-storage";
import {
  isWorkspaceReady,
  type WorkspaceState,
} from "@/features/workspace/model/workspace-state";

export type RouteBrainStatus =
  | { status: "none" }
  | { status: "syncing" }
  | { status: "ready"; brainId: string }
  | { status: "archived"; brainId: string; name: string }
  | { status: "unavailable"; brainId: string };

type WorkspaceContextValue = {
  state: WorkspaceState;
  selectedOrganizationId: string | null;
  selectedBrainId: string | null;
  selectedOrganization: OrganizationListItem | null;
  selectedBrain: BrainListItem | null;
  organizations: readonly OrganizationListItem[];
  brains: readonly BrainListItem[];
  isWorkspaceReady: boolean;
  routeBrainStatus: RouteBrainStatus;
  selectOrganization: (organizationId: string) => void;
  selectBrain: (brainId: string) => void;
  retryOrganizations: () => void;
  retryBrains: () => void;
  clearPersistedSelection: () => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function toApiError(error: unknown): ApiError {
  if (isApiError(error)) {
    return error;
  }

  return new ApiError({
    code: "UNAVAILABLE",
    message: "Workspace context is temporarily unavailable.",
    status: 0,
  });
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const auth = useAuthSession();
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const userId = auth.status === "authenticated" ? auth.user?.id : null;
  const authenticated = Boolean(userId);

  const [selection, setSelection] = useState<WorkspaceSelectionIds>({
    organizationId: null,
    brainId: null,
  });
  const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);
  const routeBrain = parseBrainRoute(pathname);
  const pendingOrgNavigationRef = useRef(false);

  useEffect(() => {
    if (!userId) {
      setHydratedUserId(null);
      setSelection({ organizationId: null, brainId: null });
      return;
    }

    if (hydratedUserId === userId) {
      return;
    }

    setSelection(readWorkspaceSelection(userId));
    setHydratedUserId(userId);
  }, [userId, hydratedUserId]);

  const persist = useCallback(
    (next: WorkspaceSelectionIds) => {
      if (!userId) {
        return;
      }
      writeWorkspaceSelection(userId, next);
    },
    [userId],
  );

  const updateSelection = useCallback(
    (next: WorkspaceSelectionIds) => {
      setSelection((prev) => {
        if (
          prev.organizationId === next.organizationId &&
          prev.brainId === next.brainId
        ) {
          return prev;
        }
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const organizationsQuery = useQuery({
    ...organizationsQueryOptions(authenticated && hydratedUserId === userId),
  });

  const organizations = organizationsQuery.data?.items ?? [];

  useEffect(() => {
    if (!authenticated || hydratedUserId !== userId) {
      return;
    }
    if (!organizationsQuery.isSuccess) {
      return;
    }

    const resolved = resolveOrganizationSelection(
      organizations,
      selection.organizationId,
    );

    if (
      resolved.organizationId === selection.organizationId &&
      !(resolved.shouldClearBrain && selection.brainId)
    ) {
      return;
    }

    updateSelection({
      organizationId: resolved.organizationId,
      brainId: resolved.shouldClearBrain ? null : selection.brainId,
    });
  }, [
    authenticated,
    hydratedUserId,
    userId,
    organizationsQuery.isSuccess,
    organizations,
    selection.organizationId,
    selection.brainId,
    updateSelection,
  ]);

  const selectedOrganizationId = selection.organizationId;
  const selectedOrganization = findOrganization(
    organizations,
    selectedOrganizationId,
  );

  const brainsQuery = useQuery({
    ...organizationBrainsQueryOptions(
      selectedOrganization ? selectedOrganizationId : null,
      authenticated && Boolean(selectedOrganization),
    ),
  });

  const brains = brainsQuery.data?.items ?? [];

  useEffect(() => {
    if (!authenticated || !selectedOrganization) {
      return;
    }
    if (!brainsQuery.isSuccess) {
      return;
    }

    const resolvedBrainId = resolveBrainSelection(
      brains,
      selectedOrganization.id,
      selection.brainId,
    );

    if (resolvedBrainId === selection.brainId) {
      if (pendingOrgNavigationRef.current && resolvedBrainId && routeBrain) {
        pendingOrgNavigationRef.current = false;
        const nextPath = rewriteBrainScopedPath(pathname, resolvedBrainId);
        if (nextPath && nextPath !== pathname) {
          void navigate({ to: nextPath });
        }
      } else if (pendingOrgNavigationRef.current && !resolvedBrainId) {
        pendingOrgNavigationRef.current = false;
        if (routeBrain) {
          void navigate({ to: "/home" });
        }
      }
      return;
    }

    updateSelection({
      organizationId: selectedOrganization.id,
      brainId: resolvedBrainId,
    });

    if (pendingOrgNavigationRef.current && resolvedBrainId && routeBrain) {
      pendingOrgNavigationRef.current = false;
      const nextPath = rewriteBrainScopedPath(pathname, resolvedBrainId);
      if (nextPath && nextPath !== pathname) {
        void navigate({ to: nextPath });
      }
    } else if (pendingOrgNavigationRef.current && !resolvedBrainId) {
      pendingOrgNavigationRef.current = false;
      if (routeBrain) {
        void navigate({ to: "/home" });
      }
    }
  }, [
    authenticated,
    selectedOrganization,
    brainsQuery.isSuccess,
    brains,
    selection.brainId,
    updateSelection,
    routeBrain,
    pathname,
    navigate,
  ]);

  const selectedBrain = findBrain(brains, selection.brainId);

  const routeBrainInList = Boolean(
    routeBrain && brains.some((brain) => brain.id === routeBrain.brainId),
  );

  const shouldFetchRouteBrainDetail = Boolean(
    authenticated &&
      routeBrain &&
      organizationsQuery.isSuccess &&
      brainsQuery.fetchStatus !== "fetching" &&
      (brainsQuery.isSuccess || !selectedOrganization) &&
      !routeBrainInList,
  );

  const routeDetailQuery = useQuery({
    ...brainDetailQueryOptions(
      routeBrain?.brainId ?? null,
      shouldFetchRouteBrainDetail,
    ),
  });

  useEffect(() => {
    if (!authenticated || !routeBrain || !organizationsQuery.isSuccess) {
      return;
    }

    if (routeBrainInList && selectedOrganization) {
      if (selection.brainId !== routeBrain.brainId) {
        updateSelection({
          organizationId: selectedOrganization.id,
          brainId: routeBrain.brainId,
        });
      }
      return;
    }

    if (!routeDetailQuery.isSuccess || !routeDetailQuery.data) {
      return;
    }

    const detail = routeDetailQuery.data;
    if (detail.status === "ARCHIVED") {
      return;
    }

    const orgAccessible = organizations.some(
      (org) => org.id === detail.organizationId,
    );
    if (!orgAccessible) {
      return;
    }

    if (
      selection.organizationId === detail.organizationId &&
      selection.brainId === detail.id
    ) {
      return;
    }

    updateSelection({
      organizationId: detail.organizationId,
      brainId: detail.id,
    });
  }, [
    authenticated,
    routeBrain,
    organizationsQuery.isSuccess,
    routeBrainInList,
    selectedOrganization,
    selection.brainId,
    selection.organizationId,
    routeDetailQuery.isSuccess,
    routeDetailQuery.data,
    organizations,
    updateSelection,
  ]);

  const routeBrainStatus = useMemo<RouteBrainStatus>(() => {
    if (!routeBrain) {
      return { status: "none" };
    }

    if (routeBrainInList) {
      return { status: "ready", brainId: routeBrain.brainId };
    }

    if (!organizationsQuery.isSuccess) {
      return { status: "syncing" };
    }

    if (selectedOrganization && !brainsQuery.isSuccess && !brainsQuery.isError) {
      return { status: "syncing" };
    }

    if (shouldFetchRouteBrainDetail) {
      if (routeDetailQuery.isPending) {
        return { status: "syncing" };
      }
      if (routeDetailQuery.isError) {
        return { status: "unavailable", brainId: routeBrain.brainId };
      }
      if (routeDetailQuery.data?.status === "ARCHIVED") {
        return {
          status: "archived",
          brainId: routeBrain.brainId,
          name: routeDetailQuery.data.name,
        };
      }
      if (routeDetailQuery.data?.status === "ACTIVE") {
        if (selection.brainId === routeBrain.brainId) {
          return { status: "ready", brainId: routeBrain.brainId };
        }
        return { status: "syncing" };
      }
    }

    return { status: "unavailable", brainId: routeBrain.brainId };
  }, [
    routeBrain,
    routeBrainInList,
    organizationsQuery.isSuccess,
    selectedOrganization,
    brainsQuery.isSuccess,
    brainsQuery.isError,
    shouldFetchRouteBrainDetail,
    routeDetailQuery.isPending,
    routeDetailQuery.isError,
    routeDetailQuery.data,
    selection.brainId,
  ]);

  useEffect(() => {
    if (
      routeBrainStatus.status !== "archived" ||
      !routeBrain ||
      !isOperationalBrainFeature(routeBrain.feature)
    ) {
      return;
    }

    void navigate({
      to: "/brains/$brainId/overview",
      params: { brainId: routeBrain.brainId },
      replace: true,
    });
  }, [routeBrainStatus, routeBrain, navigate]);

  const state = useMemo<WorkspaceState>(() => {
    if (!authenticated || hydratedUserId !== userId) {
      return { status: "loading-organizations" };
    }

    if (organizationsQuery.isPending) {
      return { status: "loading-organizations" };
    }

    if (organizationsQuery.isError) {
      return {
        status: "organizations-error",
        error: toApiError(organizationsQuery.error),
      };
    }

    if (organizationsQuery.isSuccess && organizations.length === 0) {
      return { status: "no-organizations" };
    }

    if (!selectedOrganization) {
      return { status: "loading-organizations" };
    }

    if (!brainsQuery.isSuccess) {
      if (brainsQuery.isError) {
        return {
          status: "brains-error",
          organization: selectedOrganization,
          error: toApiError(brainsQuery.error),
        };
      }
      return {
        status: "loading-brains",
        organization: selectedOrganization,
      };
    }

    if (brains.length === 0) {
      return {
        status: "no-brains",
        organization: selectedOrganization,
      };
    }

    if (selectedBrain) {
      return {
        status: "ready",
        organization: selectedOrganization,
        brain: selectedBrain,
      };
    }

    return {
      status: "loading-brains",
      organization: selectedOrganization,
    };
  }, [
    authenticated,
    hydratedUserId,
    userId,
    organizationsQuery.isPending,
    organizationsQuery.isError,
    organizationsQuery.isSuccess,
    organizationsQuery.error,
    organizations.length,
    selectedOrganization,
    brainsQuery.isSuccess,
    brainsQuery.isError,
    brainsQuery.error,
    brains.length,
    selectedBrain,
  ]);

  const selectOrganization = useCallback(
    (organizationId: string) => {
      if (organizationId === selection.organizationId) {
        return;
      }
      pendingOrgNavigationRef.current = Boolean(routeBrain);
      updateSelection({ organizationId, brainId: null });
    },
    [selection.organizationId, routeBrain, updateSelection],
  );

  const selectBrain = useCallback(
    (brainId: string) => {
      if (!selectedOrganizationId) {
        return;
      }
      const brain = brains.find((item) => item.id === brainId);
      if (!brain || brain.organizationId !== selectedOrganizationId) {
        return;
      }

      updateSelection({
        organizationId: selectedOrganizationId,
        brainId,
      });

      const nextPath = rewriteBrainScopedPath(pathname, brainId);
      if (nextPath && nextPath !== pathname) {
        void navigate({ to: nextPath });
      }
    },
    [selectedOrganizationId, brains, updateSelection, pathname, navigate],
  );

  const clearPersistedSelection = useCallback(() => {
    if (userId) {
      clearWorkspaceSelection(userId);
    }
    setSelection({ organizationId: null, brainId: null });
  }, [userId]);

  const retryOrganizations = useCallback(() => {
    void organizationsQuery.refetch();
  }, [organizationsQuery]);

  const retryBrains = useCallback(() => {
    void brainsQuery.refetch();
  }, [brainsQuery]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      state,
      selectedOrganizationId: selection.organizationId,
      selectedBrainId: selection.brainId,
      selectedOrganization,
      selectedBrain,
      organizations,
      brains: selectedOrganization && brainsQuery.isSuccess ? brains : [],
      isWorkspaceReady: isWorkspaceReady(state),
      routeBrainStatus,
      selectOrganization,
      selectBrain,
      retryOrganizations,
      retryBrains,
      clearPersistedSelection,
    }),
    [
      state,
      selection.organizationId,
      selection.brainId,
      selectedOrganization,
      selectedBrain,
      organizations,
      brains,
      brainsQuery.isSuccess,
      routeBrainStatus,
      selectOrganization,
      selectBrain,
      retryOrganizations,
      retryBrains,
      clearPersistedSelection,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return value;
}

export function useWorkspaceOptional(): WorkspaceContextValue | null {
  return useContext(WorkspaceContext);
}
