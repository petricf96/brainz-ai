import type { BrainFeatureKey } from "@/shared/types/shell-navigation";

const BRAIN_FEATURES = new Set<BrainFeatureKey>([
  "overview",
  "sources",
  "processing",
  "proposals",
  "memory",
]);

const OPERATIONAL_FEATURES = new Set<BrainFeatureKey>([
  "sources",
  "processing",
  "proposals",
  "memory",
]);

export function isBrainFeatureKey(value: string): value is BrainFeatureKey {
  return BRAIN_FEATURES.has(value as BrainFeatureKey);
}

export function parseBrainRoute(pathname: string): {
  brainId: string;
  feature: BrainFeatureKey;
  sourceId?: string;
  processingRunId?: string;
  proposalId?: string;
  memoryId?: string;
} | null {
  const sourceDetail = pathname.match(
    /^\/brains\/([^/]+)\/sources\/([^/]+)\/?$/,
  );
  if (sourceDetail?.[1] && sourceDetail[2]) {
    return {
      brainId: sourceDetail[1],
      feature: "sources",
      sourceId: sourceDetail[2],
    };
  }

  const proposalDetail = pathname.match(
    /^\/brains\/([^/]+)\/proposals\/([^/]+)\/?$/,
  );
  if (proposalDetail?.[1] && proposalDetail[2]) {
    return {
      brainId: proposalDetail[1],
      feature: "proposals",
      proposalId: proposalDetail[2],
    };
  }

  const memoryDetail = pathname.match(
    /^\/brains\/([^/]+)\/memory\/([^/]+)\/?$/,
  );
  if (memoryDetail?.[1] && memoryDetail[2]) {
    return {
      brainId: memoryDetail[1],
      feature: "memory",
      memoryId: memoryDetail[2],
    };
  }

  const processingDetail = pathname.match(
    /^\/brains\/([^/]+)\/processing\/([^/]+)\/?$/,
  );
  if (processingDetail?.[1] && processingDetail[2]) {
    return {
      brainId: processingDetail[1],
      feature: "processing",
      processingRunId: processingDetail[2],
    };
  }

  const match = pathname.match(/^\/brains\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (!match?.[1]) {
    return null;
  }

  const featureSegment = match[2] ?? "overview";
  if (!isBrainFeatureKey(featureSegment)) {
    return null;
  }

  return {
    brainId: match[1],
    feature: featureSegment,
  };
}

/**
 * Rewrites a Brain-scoped path to another Brain while preserving the feature.
 * Source/proposal/memory detail drops to the feature list (ids are not portable).
 */
export function rewriteBrainScopedPath(
  pathname: string,
  nextBrainId: string,
): string | null {
  const parsed = parseBrainRoute(pathname);
  if (!parsed) {
    return null;
  }

  if (parsed.sourceId) {
    return `/brains/${nextBrainId}/sources`;
  }

  if (parsed.proposalId) {
    return `/brains/${nextBrainId}/proposals`;
  }

  if (parsed.memoryId) {
    return `/brains/${nextBrainId}/memory`;
  }

  if (parsed.processingRunId) {
    return `/brains/${nextBrainId}/processing`;
  }

  return `/brains/${nextBrainId}/${parsed.feature}`;
}

export function isOperationalBrainFeature(feature: BrainFeatureKey): boolean {
  return OPERATIONAL_FEATURES.has(feature);
}

export function brainFeatureToPath(
  brainId: string,
  feature: BrainFeatureKey,
): string {
  return `/brains/${brainId}/${feature}`;
}
