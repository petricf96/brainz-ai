export const SOURCE_SUBMITTED_V1 = "knowledge.source-submitted.v1" as const;

export type SourceSubmittedV1Payload = {
  sourceId: string;
  brainId: string;
  organizationId: string;
  sourceType: "PLAIN_TEXT";
  submittedByUserId: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseSourceSubmittedV1Payload(
  payload: unknown,
): SourceSubmittedV1Payload {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("SourceSubmitted.v1 payload must be a non-null object");
  }

  const record = payload as Record<string, unknown>;
  const { sourceId, brainId, organizationId, sourceType, submittedByUserId } =
    record;

  if (typeof sourceId !== "string" || !UUID_PATTERN.test(sourceId)) {
    throw new Error("SourceSubmitted.v1 sourceId must be a valid UUID");
  }

  if (typeof brainId !== "string" || !UUID_PATTERN.test(brainId)) {
    throw new Error("SourceSubmitted.v1 brainId must be a valid UUID");
  }

  if (typeof organizationId !== "string" || !UUID_PATTERN.test(organizationId)) {
    throw new Error("SourceSubmitted.v1 organizationId must be a valid UUID");
  }

  if (sourceType !== "PLAIN_TEXT") {
    throw new Error('SourceSubmitted.v1 sourceType must be "PLAIN_TEXT"');
  }

  if (
    typeof submittedByUserId !== "string" ||
    !UUID_PATTERN.test(submittedByUserId)
  ) {
    throw new Error("SourceSubmitted.v1 submittedByUserId must be a valid UUID");
  }

  return {
    sourceId,
    brainId,
    organizationId,
    sourceType,
    submittedByUserId,
  };
}
