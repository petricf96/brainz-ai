const DEFAULT_CONTENT_PREVIEW_CODE_POINTS = 300;

export function buildContentPreview(
  content: string,
  maxCodePoints = DEFAULT_CONTENT_PREVIEW_CODE_POINTS,
): string {
  const codePoints = Array.from(content);

  if (codePoints.length <= maxCodePoints) {
    return content;
  }

  const preview = codePoints
    .slice(0, maxCodePoints)
    .join("")
    .replace(/\s+$/u, "");

  return `${preview}…`;
}
