import {
  sanitizeSensitiveError,
  sanitizeSensitiveText,
} from "../src/infrastructure/sensitive-error/sanitize-sensitive-error";

describe("sanitizeSensitiveError (unit)", () => {
  const fixtures = [
    {
      name: "Authorization header",
      input: "Request failed Authorization: Bearer secret-token-value",
      mustNotContain: ["secret-token-value"],
      mustContain: ["authorization: [redacted]"],
    },
    {
      name: "Bearer token",
      input: "Unauthorized Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig",
      mustNotContain: ["eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"],
      mustContain: ["Bearer [redacted]"],
    },
    {
      name: "Google AI key",
      input: "Invalid key AIzaSyDummyKeyValue1234567890abcd in request",
      mustNotContain: ["AIzaSyDummyKeyValue1234567890abcd"],
      mustContain: ["[redacted-api-key]"],
    },
    {
      name: "Database URL",
      input: "connect failed postgresql://brainz:brainz@localhost:5432/brainz",
      mustNotContain: ["postgresql://brainz:brainz@localhost:5432/brainz"],
      mustContain: ["[redacted-connection]"],
    },
    {
      name: "JWT",
      input:
        "token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U rejected",
      mustNotContain: [
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0",
      ],
      mustContain: ["[redacted-jwt]"],
    },
    {
      name: "Cookie",
      input: "Missing session Cookie: brainz_refresh_token=raw-refresh-secret",
      mustNotContain: ["raw-refresh-secret"],
      mustContain: ["cookie=[redacted]"],
    },
    {
      name: "Password",
      input: "Auth failed password=SuperSecret123!",
      mustNotContain: ["SuperSecret123!"],
      mustContain: ["password=[redacted]"],
    },
    {
      name: "Generic API key",
      input: "Config invalid api_key=sk-live-abcdef123456",
      mustNotContain: ["sk-live-abcdef123456"],
      mustContain: ["api_key=[redacted]"],
    },
    {
      name: "Access token field",
      input: "Leak access_token=at-live-value-here in response",
      mustNotContain: ["at-live-value-here"],
      mustContain: ["access_token=[redacted]"],
    },
    {
      name: "Refresh token field",
      input: "Leak refresh_token=rt-live-value-here in response",
      mustNotContain: ["rt-live-value-here"],
      mustContain: ["refresh_token=[redacted]"],
    },
  ] as const;

  it.each(fixtures)(
    "redacts $name while preserving safe context",
    ({ input, mustNotContain, mustContain }) => {
      const sanitized = sanitizeSensitiveText(input);

      for (const fragment of mustNotContain) {
        expect(sanitized).not.toContain(fragment);
      }

      for (const fragment of mustContain) {
        expect(sanitized).toContain(fragment);
      }

      expect(sanitized.length).toBeGreaterThan(0);
    },
  );

  it("sanitizes Error instances", () => {
    const sanitized = sanitizeSensitiveError(
      new Error("Gemini failed api_key=AIzaSyDummyKeyValue1234567890abcd"),
    );

    expect(sanitized).toContain("api_key=[redacted]");
    expect(sanitized).not.toContain("AIzaSyDummyKeyValue1234567890abcd");
  });

  it("truncates very long messages", () => {
    const sanitized = sanitizeSensitiveText("x".repeat(3_000));
    expect(sanitized.length).toBeLessThanOrEqual(2_000);
  });
});
