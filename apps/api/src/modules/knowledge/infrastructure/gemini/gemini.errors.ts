export class GeminiAuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiAuthenticationError";
  }
}

export class GeminiRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiRateLimitError";
  }
}

export class GeminiProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiProviderError";
  }
}

export class GeminiResponseBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiResponseBlockedError";
  }
}
