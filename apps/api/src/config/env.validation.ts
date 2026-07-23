import { validateAuthEnv } from "../modules/identity-organization/infrastructure/authentication/auth.config";

const requiredStringVariables = [
  "DATABASE_URL",
  "WEB_ORIGIN",
] as const;

function parseOptionalPositiveInt(
  value: unknown,
  name: string,
): void {
  if (value === undefined || value === null || value === "") {
    return;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

function parseOptionalBoolean(value: unknown, name: string): void {
  if (value === undefined || value === null || value === "") {
    return;
  }

  if (typeof value === "boolean") {
    return;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (
      normalized === "true" ||
      normalized === "false" ||
      normalized === "1" ||
      normalized === "0"
    ) {
      return;
    }
  }

  throw new Error(`${name} must be a boolean`);
}

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  for (const key of requiredStringVariables) {
    const value = config[key];

    if (typeof value !== "string" || value.length === 0) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  const port = config.PORT;

  if (port !== undefined && Number.isNaN(Number(port))) {
    throw new Error("PORT must be a number");
  }

  parseOptionalBoolean(config.OUTBOX_PROCESSOR_ENABLED, "OUTBOX_PROCESSOR_ENABLED");
  parseOptionalPositiveInt(config.OUTBOX_POLL_INTERVAL_MS, "OUTBOX_POLL_INTERVAL_MS");
  parseOptionalPositiveInt(config.OUTBOX_BATCH_SIZE, "OUTBOX_BATCH_SIZE");
  parseOptionalPositiveInt(config.OUTBOX_MAX_ATTEMPTS, "OUTBOX_MAX_ATTEMPTS");
  parseOptionalPositiveInt(config.OUTBOX_LOCK_TIMEOUT_MS, "OUTBOX_LOCK_TIMEOUT_MS");

  if (
    config.OUTBOX_BATCH_SIZE !== undefined &&
    config.OUTBOX_BATCH_SIZE !== null &&
    config.OUTBOX_BATCH_SIZE !== "" &&
    Number(config.OUTBOX_BATCH_SIZE) > 100
  ) {
    throw new Error("OUTBOX_BATCH_SIZE must be <= 100");
  }

  parseOptionalBoolean(
    config.PROCESSING_EXECUTOR_ENABLED,
    "PROCESSING_EXECUTOR_ENABLED",
  );
  parseOptionalPositiveInt(
    config.PROCESSING_POLL_INTERVAL_MS,
    "PROCESSING_POLL_INTERVAL_MS",
  );
  parseOptionalPositiveInt(config.PROCESSING_BATCH_SIZE, "PROCESSING_BATCH_SIZE");
  parseOptionalPositiveInt(
    config.PROCESSING_LEASE_DURATION_MS,
    "PROCESSING_LEASE_DURATION_MS",
  );
  parseOptionalPositiveInt(
    config.PROCESSING_EXECUTION_TIMEOUT_MS,
    "PROCESSING_EXECUTION_TIMEOUT_MS",
  );

  if (
    config.PROCESSING_BATCH_SIZE !== undefined &&
    config.PROCESSING_BATCH_SIZE !== null &&
    config.PROCESSING_BATCH_SIZE !== "" &&
    Number(config.PROCESSING_BATCH_SIZE) > 20
  ) {
    throw new Error("PROCESSING_BATCH_SIZE must be <= 20");
  }

  const leaseDuration = config.PROCESSING_LEASE_DURATION_MS;
  const executionTimeout = config.PROCESSING_EXECUTION_TIMEOUT_MS;

  if (
    leaseDuration !== undefined &&
    leaseDuration !== null &&
    leaseDuration !== "" &&
    executionTimeout !== undefined &&
    executionTimeout !== null &&
    executionTimeout !== "" &&
    Number(leaseDuration) <= Number(executionTimeout)
  ) {
    throw new Error(
      "PROCESSING_LEASE_DURATION_MS must be greater than PROCESSING_EXECUTION_TIMEOUT_MS",
    );
  }

  const provider = config.PROCESSING_ENGINE_PROVIDER;
  if (
    provider !== undefined &&
    provider !== null &&
    provider !== "" &&
    String(provider).trim().toLowerCase() !== "gemini"
  ) {
    throw new Error('PROCESSING_ENGINE_PROVIDER must be one of: "gemini"');
  }

  parseOptionalPositiveInt(
    config.GEMINI_REQUEST_TIMEOUT_MS,
    "GEMINI_REQUEST_TIMEOUT_MS",
  );
  parseOptionalPositiveInt(
    config.GEMINI_MAX_OUTPUT_TOKENS,
    "GEMINI_MAX_OUTPUT_TOKENS",
  );
  parseOptionalPositiveInt(config.GEMINI_MAX_PROPOSALS, "GEMINI_MAX_PROPOSALS");

  if (
    config.GEMINI_MODEL !== undefined &&
    config.GEMINI_MODEL !== null &&
    config.GEMINI_MODEL !== "" &&
    (typeof config.GEMINI_MODEL !== "string" ||
      config.GEMINI_MODEL.trim().length === 0 ||
      String(config.GEMINI_MODEL).length > 160)
  ) {
    throw new Error("GEMINI_MODEL must be a non-empty string of at most 160 characters");
  }

  if (
    config.GEMINI_MAX_PROPOSALS !== undefined &&
    config.GEMINI_MAX_PROPOSALS !== null &&
    config.GEMINI_MAX_PROPOSALS !== "" &&
    Number(config.GEMINI_MAX_PROPOSALS) > 20
  ) {
    throw new Error("GEMINI_MAX_PROPOSALS must be <= 20");
  }

  if (
    config.GEMINI_REQUEST_TIMEOUT_MS !== undefined &&
    config.GEMINI_REQUEST_TIMEOUT_MS !== null &&
    config.GEMINI_REQUEST_TIMEOUT_MS !== "" &&
    executionTimeout !== undefined &&
    executionTimeout !== null &&
    executionTimeout !== "" &&
    Number(config.GEMINI_REQUEST_TIMEOUT_MS) > Number(executionTimeout)
  ) {
    throw new Error(
      "GEMINI_REQUEST_TIMEOUT_MS must not exceed PROCESSING_EXECUTION_TIMEOUT_MS",
    );
  }

  validateAuthEnv(config);

  return config;
}
