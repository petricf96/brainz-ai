export type ProcessingExecutorConfig = {
  executorEnabled: boolean;
  pollIntervalMs: number;
  batchSize: number;
  leaseDurationMs: number;
  executionTimeoutMs: number;
};

export const PROCESSING_EXECUTOR_CONFIG = Symbol("PROCESSING_EXECUTOR_CONFIG");

const DEFAULTS: ProcessingExecutorConfig = {
  executorEnabled: false,
  pollIntervalMs: 1_000,
  batchSize: 5,
  leaseDurationMs: 180_000,
  executionTimeoutMs: 120_000,
};

const MAX_BATCH_SIZE = 20;

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (normalized === "true" || normalized === "1") {
      return true;
    }

    if (normalized === "false" || normalized === "0") {
      return false;
    }
  }

  throw new Error("PROCESSING_EXECUTOR_ENABLED must be a boolean");
}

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

export function resolveProcessingExecutorConfig(
  env: Record<string, unknown>,
): ProcessingExecutorConfig {
  const batchSize = parsePositiveInt(
    env.PROCESSING_BATCH_SIZE,
    DEFAULTS.batchSize,
    "PROCESSING_BATCH_SIZE",
  );

  if (batchSize > MAX_BATCH_SIZE) {
    throw new Error(`PROCESSING_BATCH_SIZE must be between 1 and ${MAX_BATCH_SIZE}`);
  }

  const leaseDurationMs = parsePositiveInt(
    env.PROCESSING_LEASE_DURATION_MS,
    DEFAULTS.leaseDurationMs,
    "PROCESSING_LEASE_DURATION_MS",
  );
  const executionTimeoutMs = parsePositiveInt(
    env.PROCESSING_EXECUTION_TIMEOUT_MS,
    DEFAULTS.executionTimeoutMs,
    "PROCESSING_EXECUTION_TIMEOUT_MS",
  );

  if (leaseDurationMs <= executionTimeoutMs) {
    throw new Error(
      "PROCESSING_LEASE_DURATION_MS must be greater than PROCESSING_EXECUTION_TIMEOUT_MS",
    );
  }

  return {
    executorEnabled: parseBoolean(
      env.PROCESSING_EXECUTOR_ENABLED,
      DEFAULTS.executorEnabled,
    ),
    pollIntervalMs: parsePositiveInt(
      env.PROCESSING_POLL_INTERVAL_MS,
      DEFAULTS.pollIntervalMs,
      "PROCESSING_POLL_INTERVAL_MS",
    ),
    batchSize,
    leaseDurationMs,
    executionTimeoutMs,
  };
}
