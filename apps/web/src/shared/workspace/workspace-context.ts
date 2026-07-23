import {
  getWorkspaceCatalog,
  type WorkspaceCatalog,
} from "@/shared/workspace/workspace-catalog";
import type { ShellBrain } from "@/shared/types/shell-navigation";
import { isUuid } from "@/shared/lib/is-uuid";

export function getBrainById(brainId: string): ShellBrain | undefined {
  return getWorkspaceCatalog().brains.find((brain) => brain.id === brainId);
}

export function getDefaultBrainId(): string | null {
  return getWorkspaceCatalog().defaultBrainId;
}

/**
 * Brain id that may safely be used for authenticated API calls.
 * Fixture ids are non-UUID and must not hit the backend.
 */
export function resolveQueryableBrainId(
  preferred?: string | null,
): string | null {
  const configured = import.meta.env.VITE_DASHBOARD_BRAIN_ID;
  const catalog = getWorkspaceCatalog();
  const candidates = [
    preferred,
    typeof configured === "string" ? configured : null,
    catalog.defaultBrainId,
    ...catalog.brains.map((brain) => brain.id),
  ];

  for (const candidate of candidates) {
    if (isUuid(candidate)) {
      return candidate;
    }
  }

  return null;
}

export function resolveNavigationBrainId(
  preferred?: string | null,
): string | null {
  const catalog = getWorkspaceCatalog();
  if (preferred && (getBrainById(preferred) || isUuid(preferred))) {
    return preferred;
  }

  return catalog.defaultBrainId;
}

export function describeCatalogGap(catalog: WorkspaceCatalog): string | null {
  if (catalog.source === "fixtures") {
    return "Shell navigation is using development fixtures. Organization and Brain list APIs are not available yet.";
  }

  if (catalog.brains.length === 0) {
    return "No Brains are available. Organization and Brain list APIs are not available yet.";
  }

  return null;
}
