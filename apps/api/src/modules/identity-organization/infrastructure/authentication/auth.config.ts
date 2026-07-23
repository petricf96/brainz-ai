export type AuthConfig = {
  accessTokenSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenPepper: string;
  refreshTokenTtlSeconds: number;
  tokenIssuer: string;
  tokenAudience: string;
  refreshCookieName: string;
  refreshCookieSecure: boolean;
  allowedOrigins: string[];
  argon2MemoryCostKiB: number;
  argon2TimeCost: number;
  argon2Parallelism: number;
};

export const AUTH_CONFIG = Symbol("AUTH_CONFIG");

const MIN_SECRET_LENGTH = 32;

function requireString(
  config: Record<string, unknown>,
  key: string,
): string {
  const value = config[key];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value.trim();
}

function requireSecret(
  config: Record<string, unknown>,
  key: string,
): string {
  const value = requireString(config, key);

  if (value.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `${key} must be at least ${MIN_SECRET_LENGTH} characters`,
    );
  }

  return value;
}

function requirePositiveInt(
  config: Record<string, unknown>,
  key: string,
): number {
  const raw = config[key];

  if (typeof raw !== "string" && typeof raw !== "number") {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  const parsed = Number(raw);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${key} must be a positive integer`);
  }

  return parsed;
}

function parseBoolean(
  config: Record<string, unknown>,
  key: string,
): boolean {
  const value = config[key];

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  const normalized = value.trim().toLowerCase();

  if (normalized === "true" || normalized === "1") {
    return true;
  }

  if (normalized === "false" || normalized === "0") {
    return false;
  }

  throw new Error(`${key} must be a boolean`);
}

function parseAllowedOrigins(
  config: Record<string, unknown>,
): string[] {
  const explicit = config.AUTH_ALLOWED_ORIGINS;
  const webOrigin = config.WEB_ORIGIN;

  const origins: string[] = [];

  if (typeof explicit === "string" && explicit.trim().length > 0) {
    for (const part of explicit.split(",")) {
      const trimmed = part.trim();
      if (trimmed.length > 0) {
        origins.push(trimmed);
      }
    }
  }

  if (typeof webOrigin === "string" && webOrigin.trim().length > 0) {
    const trimmed = webOrigin.trim();
    if (!origins.includes(trimmed)) {
      origins.push(trimmed);
    }
  }

  if (origins.length === 0) {
    throw new Error(
      "At least one allowed origin is required via AUTH_ALLOWED_ORIGINS or WEB_ORIGIN",
    );
  }

  if (origins.includes("*")) {
    throw new Error(
      "Wildcard origins are not allowed with credentialed CORS",
    );
  }

  return origins;
}

export function resolveAuthConfig(
  config: Record<string, unknown>,
): AuthConfig {
  const accessTokenTtlSeconds = requirePositiveInt(
    config,
    "AUTH_ACCESS_TOKEN_TTL_SECONDS",
  );
  const refreshTokenTtlSeconds = requirePositiveInt(
    config,
    "AUTH_REFRESH_TOKEN_TTL_SECONDS",
  );
  const argon2MemoryCostKiB = requirePositiveInt(
    config,
    "AUTH_ARGON2_MEMORY_COST_KIB",
  );
  const argon2TimeCost = requirePositiveInt(config, "AUTH_ARGON2_TIME_COST");
  const argon2Parallelism = requirePositiveInt(
    config,
    "AUTH_ARGON2_PARALLELISM",
  );

  if (argon2MemoryCostKiB < 8_192) {
    throw new Error("AUTH_ARGON2_MEMORY_COST_KIB must be >= 8192");
  }

  if (argon2TimeCost < 2) {
    throw new Error("AUTH_ARGON2_TIME_COST must be >= 2");
  }

  if (argon2Parallelism < 1 || argon2Parallelism > 16) {
    throw new Error("AUTH_ARGON2_PARALLELISM must be between 1 and 16");
  }

  if (accessTokenTtlSeconds > 3_600) {
    throw new Error("AUTH_ACCESS_TOKEN_TTL_SECONDS must be <= 3600");
  }

  if (refreshTokenTtlSeconds < accessTokenTtlSeconds) {
    throw new Error(
      "AUTH_REFRESH_TOKEN_TTL_SECONDS must be >= AUTH_ACCESS_TOKEN_TTL_SECONDS",
    );
  }

  return {
    accessTokenSecret: requireSecret(config, "AUTH_ACCESS_TOKEN_SECRET"),
    accessTokenTtlSeconds,
    refreshTokenPepper: requireSecret(config, "AUTH_REFRESH_TOKEN_PEPPER"),
    refreshTokenTtlSeconds,
    tokenIssuer: requireString(config, "AUTH_TOKEN_ISSUER"),
    tokenAudience: requireString(config, "AUTH_TOKEN_AUDIENCE"),
    refreshCookieName: requireString(config, "AUTH_REFRESH_COOKIE_NAME"),
    refreshCookieSecure: parseBoolean(config, "AUTH_REFRESH_COOKIE_SECURE"),
    allowedOrigins: parseAllowedOrigins(config),
    argon2MemoryCostKiB,
    argon2TimeCost,
    argon2Parallelism,
  };
}

export function validateAuthEnv(config: Record<string, unknown>): void {
  resolveAuthConfig(config);
}
