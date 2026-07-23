export type GeminiConfig = {
  apiKey: string | null;
  model: string;
  requestTimeoutMs: number;
  maxOutputTokens: number;
  maxProposals: number;
};

export const GEMINI_CONFIG = Symbol("GEMINI_CONFIG");

const DEFAULTS = {
  model: "gemini-3-flash-preview",
  requestTimeoutMs: 90_000,
  maxOutputTokens: 4_096,
  maxProposals: 20,
} as const;

const MAX_MODEL_LENGTH = 160;
const MAX_OUTPUT_TOKENS = 16_384;
const MAX_PROPOSALS = 20;

function parsePositiveInt(
  value: unknown,
  fallback: number,
  name: string,
): number {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }

  return parsed;
}

export function resolveGeminiConfig(
  env: Record<string, unknown>,
  options: {
    requireApiKey: boolean;
    executionTimeoutMs: number;
  },
): GeminiConfig {
  const rawKey = env.GEMINI_API_KEY;
  let apiKey: string | null = null;

  if (typeof rawKey === "string" && rawKey.trim().length > 0) {
    apiKey = rawKey.trim();
  }

  if (options.requireApiKey && !apiKey) {
    throw new Error(
      "GEMINI_API_KEY is required when the Gemini processing engine is enabled",
    );
  }

  const modelValue = env.GEMINI_MODEL;
  const model =
    modelValue === undefined || modelValue === null || modelValue === ""
      ? DEFAULTS.model
      : String(modelValue).trim();

  if (model.length === 0) {
    throw new Error("GEMINI_MODEL must be a non-empty string");
  }

  if (model.length > MAX_MODEL_LENGTH) {
    throw new Error(
      `GEMINI_MODEL must be at most ${MAX_MODEL_LENGTH} characters`,
    );
  }

  const requestTimeoutMs = parsePositiveInt(
    env.GEMINI_REQUEST_TIMEOUT_MS,
    DEFAULTS.requestTimeoutMs,
    "GEMINI_REQUEST_TIMEOUT_MS",
  );

  if (requestTimeoutMs > options.executionTimeoutMs) {
    throw new Error(
      "GEMINI_REQUEST_TIMEOUT_MS must not exceed PROCESSING_EXECUTION_TIMEOUT_MS",
    );
  }

  const maxOutputTokens = parsePositiveInt(
    env.GEMINI_MAX_OUTPUT_TOKENS,
    DEFAULTS.maxOutputTokens,
    "GEMINI_MAX_OUTPUT_TOKENS",
  );

  if (maxOutputTokens > MAX_OUTPUT_TOKENS) {
    throw new Error(
      `GEMINI_MAX_OUTPUT_TOKENS must be at most ${MAX_OUTPUT_TOKENS}`,
    );
  }

  const maxProposals = parsePositiveInt(
    env.GEMINI_MAX_PROPOSALS,
    DEFAULTS.maxProposals,
    "GEMINI_MAX_PROPOSALS",
  );

  if (maxProposals > MAX_PROPOSALS) {
    throw new Error(`GEMINI_MAX_PROPOSALS must be between 1 and ${MAX_PROPOSALS}`);
  }

  return {
    apiKey,
    model,
    requestTimeoutMs,
    maxOutputTokens,
    maxProposals,
  };
}

export function resolveProcessingEngineProvider(
  value: unknown,
): "gemini" {
  if (value === undefined || value === null || value === "") {
    return "gemini";
  }

  if (typeof value === "string" && value.trim().toLowerCase() === "gemini") {
    return "gemini";
  }

  throw new Error(
    'PROCESSING_ENGINE_PROVIDER must be one of: "gemini"',
  );
}
