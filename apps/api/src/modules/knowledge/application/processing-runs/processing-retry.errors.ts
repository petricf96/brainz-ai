export class ProcessingRunNotFoundError extends Error {
  constructor() {
    super("Processing run not found");
    this.name = "ProcessingRunNotFoundError";
  }
}

export class ProcessingRunNotRetryableError extends Error {
  readonly code = "PROCESSING_RUN_NOT_RETRYABLE" as const;

  constructor(message = "Processing run is not retryable") {
    super(message);
    this.name = "ProcessingRunNotRetryableError";
  }
}

export class ProcessingRunNotLatestError extends Error {
  readonly code = "PROCESSING_RUN_NOT_LATEST" as const;

  constructor(message = "Processing run is not the latest attempt") {
    super(message);
    this.name = "ProcessingRunNotLatestError";
  }
}

export class ProcessingRetryConflictError extends Error {
  readonly code = "PROCESSING_RETRY_CONFLICT" as const;

  constructor(message = "Processing retry conflict") {
    super(message);
    this.name = "ProcessingRetryConflictError";
  }
}
