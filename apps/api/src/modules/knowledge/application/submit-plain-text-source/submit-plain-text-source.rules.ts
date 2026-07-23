/**
 * Application-level immutability rule:
 * submitted Source content is immutable. Corrections should create a new Source
 * (and archive the old one) or introduce SourceVersion in a later ADR.
 */
export const MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH = 100_000;
export const MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH = 240;

export function normalizeOptionalSourceTitle(
  title: string | null | undefined,
): string | null {
  if (title === undefined || title === null) {
    return null;
  }

  const trimmed = title.trim();
  return trimmed.length === 0 ? null : trimmed;
}
