export class SourceNotFoundForProcessingError extends Error {
  constructor() {
    super("Source not found for processing");
    this.name = "SourceNotFoundForProcessingError";
  }
}

export class SourceEventInconsistencyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceEventInconsistencyError";
  }
}

export class SourceNotActiveForProcessingError extends Error {
  constructor() {
    super("Source is not active and cannot be processed");
    this.name = "SourceNotActiveForProcessingError";
  }
}
