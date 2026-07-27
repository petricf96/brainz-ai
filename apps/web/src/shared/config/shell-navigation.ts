import type {
  BrainFeatureNavItem,
  SecondaryNavItem,
} from "@/shared/types/shell-navigation";

/**
 * Static shell navigation chrome (feature labels, secondary links).
 * Organization and Brain entities come from the workspace context APIs.
 */

export const BRAIN_FEATURE_NAV: readonly BrainFeatureNavItem[] = [
  { key: "overview", label: "Overview", pathSegment: "overview" },
  { key: "sources", label: "Sources", pathSegment: "sources" },
  { key: "processing", label: "Processing", pathSegment: "processing" },
  { key: "proposals", label: "Proposals", pathSegment: "proposals" },
  { key: "memory", label: "Memory", pathSegment: "memory" },
] as const;

export const SECONDARY_NAV: readonly SecondaryNavItem[] = [
  { key: "settings", label: "Settings", href: "/settings" },
  {
    key: "help",
    label: "Help",
    href: "https://example.com/help",
    external: true,
  },
] as const;

export function brainFeaturePath(
  brainId: string,
  feature: BrainFeatureNavItem["pathSegment"],
): string {
  return `/brains/${brainId}/${feature}`;
}
