export const MAX_APPROVE_TITLE_LENGTH = 240;
export const MAX_APPROVE_CONTENT_LENGTH = 10_000;
export const MAX_REJECTION_REASON_LENGTH = 1_000;

export function normalizeRequiredBoundedString(
  value: string,
  fieldName: string,
  maxLength: number,
): string {
  const normalized = value.trim();

  if (normalized.length === 0) {
    throw new Error(`${fieldName} must not be empty`);
  }

  if (normalized.length > maxLength) {
    throw new Error(`${fieldName} must be at most ${maxLength} characters`);
  }

  return normalized;
}

export function parseExpectedUpdatedAt(value: string): Date {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error("expectedUpdatedAt must be a valid ISO-8601 timestamp");
  }

  return parsed;
}
