const MAX_ERROR_LENGTH = 2_000;

export function sanitizeProcessingError(error: unknown): string {
  const rawMessage =
    error instanceof Error ? error.message : "Unknown processing error";

  const sanitized = rawMessage
    .replace(/postgresql:\/\/[^\s]+/gi, "[redacted-connection]")
    .replace(/postgres:\/\/[^\s]+/gi, "[redacted-connection]")
    .replace(/(password|passwd|pwd)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/(token|secret|api[_-]?key)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/(authorization)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[redacted-api-key]")
    .replace(/\s+/g, " ")
    .trim();

  if (sanitized.length <= MAX_ERROR_LENGTH) {
    return sanitized;
  }

  return sanitized.slice(0, MAX_ERROR_LENGTH);
}
