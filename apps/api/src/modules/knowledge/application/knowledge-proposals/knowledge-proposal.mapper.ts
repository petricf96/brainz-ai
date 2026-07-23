import { buildContentPreview } from "../shared/content-preview";

export function buildKnowledgeProposalContentPreview(
  content: string,
  maxCodePoints?: number,
): string {
  return buildContentPreview(content, maxCodePoints);
}

export function mapKnowledgeProposalConfidence(
  value: { toString(): string } | number | null,
): number | null {
  if (value === null) {
    return null;
  }

  const numeric = typeof value === "number" ? value : Number(value.toString());

  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 1) {
    throw new Error("Persisted knowledge proposal confidence is out of range");
  }

  return numeric;
}
