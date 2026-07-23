export type OutboxConfig = {
  processorEnabled: boolean;
  pollIntervalMs: number;
  batchSize: number;
  maxAttempts: number;
  lockTimeoutMs: number;
};

export const OUTBOX_CONFIG = Symbol("OUTBOX_CONFIG");

const DEFAULTS: OutboxConfig = {
  processorEnabled: true,
  pollIntervalMs: 1_000,
  batchSize: 20,
  maxAttempts: 8,
  lockTimeoutMs: 300_000,
};

const MAX_BATCH_SIZE = 100;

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

  throw new Error("OUTBOX_PROCESSOR_ENABLED must be a boolean");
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

export function resolveOutboxConfig(
  env: Record<string, unknown>,
): OutboxConfig {
  const batchSize = parsePositiveInt(
    env.OUTBOX_BATCH_SIZE,
    DEFAULTS.batchSize,
    "OUTBOX_BATCH_SIZE",
  );

  if (batchSize > MAX_BATCH_SIZE) {
    throw new Error(`OUTBOX_BATCH_SIZE must be <= ${MAX_BATCH_SIZE}`);
  }

  return {
    processorEnabled: parseBoolean(
      env.OUTBOX_PROCESSOR_ENABLED,
      DEFAULTS.processorEnabled,
    ),
    pollIntervalMs: parsePositiveInt(
      env.OUTBOX_POLL_INTERVAL_MS,
      DEFAULTS.pollIntervalMs,
      "OUTBOX_POLL_INTERVAL_MS",
    ),
    batchSize,
    maxAttempts: parsePositiveInt(
      env.OUTBOX_MAX_ATTEMPTS,
      DEFAULTS.maxAttempts,
      "OUTBOX_MAX_ATTEMPTS",
    ),
    lockTimeoutMs: parsePositiveInt(
      env.OUTBOX_LOCK_TIMEOUT_MS,
      DEFAULTS.lockTimeoutMs,
      "OUTBOX_LOCK_TIMEOUT_MS",
    ),
  };
}
