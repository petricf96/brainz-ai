export const SOURCE_NOT_FOUND = "SOURCE_NOT_FOUND" as const;
export const SOURCE_NOT_ACTIVE = "SOURCE_NOT_ACTIVE" as const;
export const SOURCE_SCOPE_MISMATCH = "SOURCE_SCOPE_MISMATCH" as const;
export const BRAIN_NOT_ACTIVE = "BRAIN_NOT_ACTIVE" as const;
export const PROCESSING_TIMEOUT = "PROCESSING_TIMEOUT" as const;
export const PROCESSING_ENGINE_ERROR = "PROCESSING_ENGINE_ERROR" as const;
export const INVALID_PROCESSING_RESULT = "INVALID_PROCESSING_RESULT" as const;
export const GEMINI_AUTHENTICATION_FAILED =
  "GEMINI_AUTHENTICATION_FAILED" as const;
export const GEMINI_RATE_LIMITED = "GEMINI_RATE_LIMITED" as const;
export const GEMINI_PROVIDER_ERROR = "GEMINI_PROVIDER_ERROR" as const;
export const GEMINI_RESPONSE_BLOCKED = "GEMINI_RESPONSE_BLOCKED" as const;

export type ProcessingErrorCode =
  | typeof SOURCE_NOT_FOUND
  | typeof SOURCE_NOT_ACTIVE
  | typeof SOURCE_SCOPE_MISMATCH
  | typeof BRAIN_NOT_ACTIVE
  | typeof PROCESSING_TIMEOUT
  | typeof PROCESSING_ENGINE_ERROR
  | typeof INVALID_PROCESSING_RESULT
  | typeof GEMINI_AUTHENTICATION_FAILED
  | typeof GEMINI_RATE_LIMITED
  | typeof GEMINI_PROVIDER_ERROR
  | typeof GEMINI_RESPONSE_BLOCKED;

export class ProcessingValidationError extends Error {
  constructor(
    readonly code: ProcessingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ProcessingValidationError";
  }
}

export class ProcessingTimeoutError extends Error {
  constructor() {
    super("ProcessingEngine execution timed out");
    this.name = "ProcessingTimeoutError";
  }
}

export class InvalidProcessingResultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidProcessingResultError";
  }
}

export class ProcessingEngineMappedError extends Error {
  constructor(
    readonly code: ProcessingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ProcessingEngineMappedError";
  }
}
