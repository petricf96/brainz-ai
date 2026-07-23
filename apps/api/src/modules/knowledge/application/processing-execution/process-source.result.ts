export type ExtractedKnowledgeProposalType =
  | "FACT"
  | "DECISION"
  | "PROCEDURE";

export type ExtractedKnowledgeProposal = {
  type: ExtractedKnowledgeProposalType;
  title: string;
  content: string;
  confidence: number | null;
};

export type ProcessSourceResult = {
  provider: string;
  model: string;
  proposals: ExtractedKnowledgeProposal[];
};

const MAX_PROVIDER_LENGTH = 120;
const MAX_MODEL_LENGTH = 160;
const MAX_TITLE_LENGTH = 240;
const MAX_CONTENT_LENGTH = 10_000;
const MAX_PROPOSALS = 20;
const PROPOSAL_TYPES = new Set<ExtractedKnowledgeProposalType>([
  "FACT",
  "DECISION",
  "PROCEDURE",
]);

function normalizeConfidence(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

export function validateExtractedKnowledgeProposal(
  value: unknown,
  index: number,
): ExtractedKnowledgeProposal {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Proposal at index ${index} must be a non-null object`);
  }

  const record = value as Record<string, unknown>;
  const allowedKeys = new Set(["type", "title", "content", "confidence"]);

  for (const key of Object.keys(record)) {
    if (!allowedKeys.has(key)) {
      throw new Error(
        `Proposal at index ${index} contains unsupported field "${key}"`,
      );
    }
  }

  const { type, title, content, confidence } = record;

  if (
    typeof type !== "string" ||
    !PROPOSAL_TYPES.has(type as ExtractedKnowledgeProposalType)
  ) {
    throw new Error(`Proposal at index ${index} has an unsupported type`);
  }

  if (typeof title !== "string") {
    throw new Error(`Proposal at index ${index} title must be a string`);
  }

  const normalizedTitle = title.trim();

  if (normalizedTitle.length === 0) {
    throw new Error(`Proposal at index ${index} title must be non-empty`);
  }

  if (normalizedTitle.length > MAX_TITLE_LENGTH) {
    throw new Error(
      `Proposal at index ${index} title must be at most ${MAX_TITLE_LENGTH} characters`,
    );
  }

  if (typeof content !== "string") {
    throw new Error(`Proposal at index ${index} content must be a string`);
  }

  const normalizedContent = content.trim();

  if (normalizedContent.length === 0) {
    throw new Error(`Proposal at index ${index} content must be non-empty`);
  }

  if (normalizedContent.length > MAX_CONTENT_LENGTH) {
    throw new Error(
      `Proposal at index ${index} content must be at most ${MAX_CONTENT_LENGTH} characters`,
    );
  }

  if (confidence !== null && typeof confidence !== "number") {
    throw new Error(
      `Proposal at index ${index} confidence must be a number or null`,
    );
  }

  if (typeof confidence === "number") {
    if (!Number.isFinite(confidence)) {
      throw new Error(
        `Proposal at index ${index} confidence must be a finite number`,
      );
    }

    if (confidence < 0 || confidence > 1) {
      throw new Error(
        `Proposal at index ${index} confidence must be between 0 and 1`,
      );
    }
  }

  return {
    type: type as ExtractedKnowledgeProposalType,
    title: normalizedTitle,
    content: normalizedContent,
    confidence:
      confidence === null ? null : normalizeConfidence(confidence as number),
  };
}

export function validateProcessSourceResult(
  result: unknown,
): ProcessSourceResult {
  if (result === null || typeof result !== "object" || Array.isArray(result)) {
    throw new Error("ProcessingEngine result must be a non-null object");
  }

  const record = result as Record<string, unknown>;
  const { provider, model, proposals } = record;

  if (typeof provider !== "string" || provider.trim().length === 0) {
    throw new Error("ProcessingEngine provider must be a non-empty string");
  }

  if (provider.length > MAX_PROVIDER_LENGTH) {
    throw new Error(
      `ProcessingEngine provider must be at most ${MAX_PROVIDER_LENGTH} characters`,
    );
  }

  if (typeof model !== "string" || model.trim().length === 0) {
    throw new Error("ProcessingEngine model must be a non-empty string");
  }

  if (model.length > MAX_MODEL_LENGTH) {
    throw new Error(
      `ProcessingEngine model must be at most ${MAX_MODEL_LENGTH} characters`,
    );
  }

  if (!Array.isArray(proposals)) {
    throw new Error("ProcessingEngine proposals must be an array");
  }

  if (proposals.length > MAX_PROPOSALS) {
    throw new Error(
      `ProcessingEngine proposals must contain at most ${MAX_PROPOSALS} items`,
    );
  }

  return {
    provider,
    model,
    proposals: proposals.map((proposal, index) =>
      validateExtractedKnowledgeProposal(proposal, index),
    ),
  };
}
