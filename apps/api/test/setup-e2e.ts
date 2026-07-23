process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://brainz:brainz@localhost:5432/brainz_test?schema=public";
process.env.PORT = "3001";
process.env.WEB_ORIGIN = "http://localhost:5173";
process.env.OUTBOX_PROCESSOR_ENABLED = "false";
process.env.OUTBOX_POLL_INTERVAL_MS = "1000";
process.env.OUTBOX_BATCH_SIZE = "20";
process.env.OUTBOX_MAX_ATTEMPTS = "8";
process.env.OUTBOX_LOCK_TIMEOUT_MS = "300000";
process.env.PROCESSING_EXECUTOR_ENABLED = "false";
process.env.PROCESSING_POLL_INTERVAL_MS = "1000";
process.env.PROCESSING_BATCH_SIZE = "5";
process.env.PROCESSING_LEASE_DURATION_MS = "180000";
process.env.PROCESSING_EXECUTION_TIMEOUT_MS = "120000";
process.env.PROCESSING_ENGINE_PROVIDER = "gemini";
process.env.GEMINI_API_KEY =
  process.env.RUN_GEMINI_INTEGRATION_TEST === "true"
    ? (process.env.GEMINI_API_KEY ?? "")
    : "";
process.env.GEMINI_MODEL = "gemini-3-flash-preview";
process.env.GEMINI_REQUEST_TIMEOUT_MS = "90000";
process.env.GEMINI_MAX_OUTPUT_TOKENS = "4096";
process.env.GEMINI_MAX_PROPOSALS = "20";
process.env.AUTH_ACCESS_TOKEN_SECRET =
  "test-access-token-secret-at-least-32-chars";
process.env.AUTH_ACCESS_TOKEN_TTL_SECONDS = "900";
process.env.AUTH_REFRESH_TOKEN_PEPPER =
  "test-refresh-token-pepper-at-least-32c";
process.env.AUTH_REFRESH_TOKEN_TTL_SECONDS = "2592000";
process.env.AUTH_TOKEN_ISSUER = "brainz-api";
process.env.AUTH_TOKEN_AUDIENCE = "brainz-web";
process.env.AUTH_REFRESH_COOKIE_NAME = "brainz_refresh_token";
process.env.AUTH_REFRESH_COOKIE_SECURE = "false";
process.env.AUTH_ALLOWED_ORIGINS = "http://localhost:5173";
process.env.AUTH_ARGON2_MEMORY_COST_KIB = "8192";
process.env.AUTH_ARGON2_TIME_COST = "2";
process.env.AUTH_ARGON2_PARALLELISM = "1";
