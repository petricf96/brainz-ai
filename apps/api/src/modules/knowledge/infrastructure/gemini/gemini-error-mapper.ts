import { ApiError } from "@google/genai";
import {
  GEMINI_AUTHENTICATION_FAILED,
  GEMINI_PROVIDER_ERROR,
  GEMINI_RATE_LIMITED,
  GEMINI_RESPONSE_BLOCKED,
  INVALID_PROCESSING_RESULT,
  ProcessingEngineMappedError,
} from "../../application/processing-execution/processing-execution.errors";
import { sanitizeProcessingError } from "../processing-execution/processing-error-sanitizer";
import {
  GeminiAuthenticationError,
  GeminiProviderError,
  GeminiRateLimitError,
  GeminiResponseBlockedError,
} from "./gemini.errors";

export function mapGeminiError(error: unknown): never {
  if (error instanceof ProcessingEngineMappedError) {
    throw error;
  }

  if (error instanceof GeminiAuthenticationError) {
    throw new ProcessingEngineMappedError(
      GEMINI_AUTHENTICATION_FAILED,
      sanitizeProcessingError(error),
    );
  }

  if (error instanceof GeminiRateLimitError) {
    throw new ProcessingEngineMappedError(
      GEMINI_RATE_LIMITED,
      sanitizeProcessingError(error),
    );
  }

  if (error instanceof GeminiResponseBlockedError) {
    throw new ProcessingEngineMappedError(
      GEMINI_RESPONSE_BLOCKED,
      sanitizeProcessingError(error),
    );
  }

  if (error instanceof GeminiProviderError) {
    throw new ProcessingEngineMappedError(
      GEMINI_PROVIDER_ERROR,
      sanitizeProcessingError(error),
    );
  }

  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      throw new ProcessingEngineMappedError(
        GEMINI_AUTHENTICATION_FAILED,
        sanitizeProcessingError(error),
      );
    }

    if (error.status === 429) {
      throw new ProcessingEngineMappedError(
        GEMINI_RATE_LIMITED,
        sanitizeProcessingError(error),
      );
    }

    throw new ProcessingEngineMappedError(
      GEMINI_PROVIDER_ERROR,
      sanitizeProcessingError(error),
    );
  }

  const message = sanitizeProcessingError(error).toLowerCase();

  if (
    message.includes("blocked") ||
    message.includes("safety") ||
    message.includes("refused")
  ) {
    throw new ProcessingEngineMappedError(
      GEMINI_RESPONSE_BLOCKED,
      sanitizeProcessingError(error),
    );
  }

  if (
    message.includes("unauthorized") ||
    message.includes("forbidden") ||
    message.includes("api key") ||
    message.includes("permission")
  ) {
    throw new ProcessingEngineMappedError(
      GEMINI_AUTHENTICATION_FAILED,
      sanitizeProcessingError(error),
    );
  }

  if (message.includes("rate limit") || message.includes("resource exhausted")) {
    throw new ProcessingEngineMappedError(
      GEMINI_RATE_LIMITED,
      sanitizeProcessingError(error),
    );
  }

  if (
    message.includes("json") ||
    message.includes("schema") ||
    message.includes("invalid processing result")
  ) {
    throw new ProcessingEngineMappedError(
      INVALID_PROCESSING_RESULT,
      sanitizeProcessingError(error),
    );
  }

  throw new ProcessingEngineMappedError(
    GEMINI_PROVIDER_ERROR,
    sanitizeProcessingError(error),
  );
}
