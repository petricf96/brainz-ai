export type WorkspaceSelectionIds = {
  organizationId: string | null;
  brainId: string | null;
};

const STORAGE_PREFIX = "brainz.workspace-selection.v1";

export function workspaceSelectionStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}.${userId}`;
}

export function readWorkspaceSelection(
  userId: string,
): WorkspaceSelectionIds {
  if (typeof window === "undefined") {
    return { organizationId: null, brainId: null };
  }

  try {
    const raw = window.localStorage.getItem(
      workspaceSelectionStorageKey(userId),
    );
    if (!raw) {
      return { organizationId: null, brainId: null };
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return { organizationId: null, brainId: null };
    }

    const record = parsed as Record<string, unknown>;
    return {
      organizationId:
        typeof record.organizationId === "string"
          ? record.organizationId
          : null,
      brainId: typeof record.brainId === "string" ? record.brainId : null,
    };
  } catch {
    return { organizationId: null, brainId: null };
  }
}

export function writeWorkspaceSelection(
  userId: string,
  selection: WorkspaceSelectionIds,
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      workspaceSelectionStorageKey(userId),
      JSON.stringify({
        organizationId: selection.organizationId,
        brainId: selection.brainId,
      }),
    );
  } catch {
    // Quota / private mode — preference is best-effort.
  }
}

export function clearWorkspaceSelection(userId: string): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(workspaceSelectionStorageKey(userId));
  } catch {
    // Ignore storage failures on logout.
  }
}
