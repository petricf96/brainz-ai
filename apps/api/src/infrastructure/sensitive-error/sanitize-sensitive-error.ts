const MAX_ERROR_LENGTH = 2_000;

/** Standalone JWT-shaped token (header.payload.signature). */
const JWT_PATTERN =
  /\beyJ[A-Za-z0-9\-_]+\.eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g;

function sanitizeMessage(rawMessage: string): string {
  const sanitized = rawMessage
    .replace(/postgresql:\/\/[^\s]+/gi, "[redacted-connection]")
    .replace(/postgres:\/\/[^\s]+/gi, "[redacted-connection]")
    .replace(/mysql:\/\/[^\s]+/gi, "[redacted-connection]")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "[redacted-connection]")
    .replace(/(?:^|\s)(?:set-)?cookie\s*[:=]\s*[^\s]+/gi, " cookie=[redacted]")
    .replace(
      /authorization\s*:\s*(?:bearer\s+)?\S+/gi,
      "authorization: [redacted]",
    )
    .replace(/authorization\s*=\s*\S+/gi, "authorization=[redacted]")
    .replace(/\bbearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [redacted]")
    .replace(JWT_PATTERN, "[redacted-jwt]")
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[redacted-api-key]")
    .replace(/(password|passwd|pwd)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(
      /(access[_-]?token|refresh[_-]?token|token|secret|api[_-]?key)\s*[:=]\s*\S+/gi,
      "$1=[redacted]",
    )
    .replace(/\s+/g, " ")
    .trim();

  if (sanitized.length <= MAX_ERROR_LENGTH) {
    return sanitized;
  }

  return sanitized.slice(0, MAX_ERROR_LENGTH);
}

export function sanitizeSensitiveError(error: unknown): string {
  const rawMessage =
    error instanceof Error ? error.message : "Unknown processing error";

  return sanitizeMessage(rawMessage);
}

export function sanitizeSensitiveText(text: string): string {
  return sanitizeMessage(text);
}
