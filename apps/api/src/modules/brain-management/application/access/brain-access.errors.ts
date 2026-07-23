export class BrainNotFoundError extends Error {
  constructor() {
    super("Brain not found");
    this.name = "BrainNotFoundError";
  }
}

export class BrainArchivedError extends Error {
  constructor() {
    super("Cannot submit a source to an archived brain");
    this.name = "BrainArchivedError";
  }
}

export class BrainAccessDeniedError extends Error {
  constructor() {
    super("User does not have permission to modify this brain");
    this.name = "BrainAccessDeniedError";
  }
}
