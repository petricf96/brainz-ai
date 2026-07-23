export class InvalidSourceContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidSourceContentError";
  }
}

export class KnowledgeProposalNotFoundError extends Error {
  constructor() {
    super("Knowledge proposal not found");
    this.name = "KnowledgeProposalNotFoundError";
  }
}

export class InvalidKnowledgeProposalCursorError extends Error {
  constructor(message = "Invalid knowledge proposal cursor") {
    super(message);
    this.name = "InvalidKnowledgeProposalCursorError";
  }
}

export class KnowledgeProposalReviewConflictError extends Error {
  readonly code = "KNOWLEDGE_PROPOSAL_REVIEW_CONFLICT" as const;

  constructor(message = "Knowledge proposal review conflict") {
    super(message);
    this.name = "KnowledgeProposalReviewConflictError";
  }
}

export class KnowledgeProposalReviewInvariantError extends Error {
  constructor(message = "Knowledge proposal review invariant violated") {
    super(message);
    this.name = "KnowledgeProposalReviewInvariantError";
  }
}

export class InvalidKnowledgeProposalReviewInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidKnowledgeProposalReviewInputError";
  }
}

export class MemoryNotFoundError extends Error {
  readonly code = "MEMORY_NOT_FOUND" as const;

  constructor() {
    super("Memory not found");
    this.name = "MemoryNotFoundError";
  }
}

export class InvalidMemoryCursorError extends Error {
  readonly code = "INVALID_MEMORY_CURSOR" as const;

  constructor(message = "Invalid memory cursor") {
    super(message);
    this.name = "InvalidMemoryCursorError";
  }
}

export class SourceNotFoundError extends Error {
  readonly code = "SOURCE_NOT_FOUND" as const;

  constructor() {
    super("Source not found");
    this.name = "SourceNotFoundError";
  }
}

export class InvalidSourceCursorError extends Error {
  readonly code = "INVALID_SOURCE_CURSOR" as const;

  constructor(message = "Invalid source cursor") {
    super(message);
    this.name = "InvalidSourceCursorError";
  }
}

export class InvalidProcessingRunCursorError extends Error {
  readonly code = "INVALID_PROCESSING_RUN_CURSOR" as const;

  constructor(message = "Invalid processing run cursor") {
    super(message);
    this.name = "InvalidProcessingRunCursorError";
  }
}
