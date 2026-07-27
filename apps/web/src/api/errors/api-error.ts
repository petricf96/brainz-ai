export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION"
  | "INVALID_CREDENTIALS"
  | "EMAIL_ALREADY_REGISTERED"
  | "SESSION_ENDED"
  | "NETWORK"
  | "UNAVAILABLE"
  | "UNKNOWN";

export type ApiFieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number | null;
  readonly fieldErrors: ApiFieldErrors;
  readonly backendCode: string | null;

  constructor(input: {
    code: ApiErrorCode;
    message: string;
    status?: number | null;
    fieldErrors?: ApiFieldErrors;
    backendCode?: string | null;
  }) {
    super(input.message);
    this.name = "ApiError";
    this.code = input.code;
    this.status = input.status ?? null;
    this.fieldErrors = input.fieldErrors ?? {};
    this.backendCode = input.backendCode ?? null;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

type NestErrorBody = {
  statusCode?: number;
  message?: unknown;
  error?: string;
  code?: string;
};

function extractBackendPayload(body: unknown): {
  message: string | null;
  code: string | null;
  fieldMessages: string[];
} {
  if (!body || typeof body !== "object") {
    return { message: null, code: null, fieldMessages: [] };
  }

  const nest = body as NestErrorBody;
  const rawMessage = nest.message;

  if (typeof rawMessage === "string") {
    return {
      message: rawMessage,
      code: typeof nest.code === "string" ? nest.code : null,
      fieldMessages: [],
    };
  }

  if (Array.isArray(rawMessage)) {
    const fieldMessages = rawMessage.filter(
      (item): item is string => typeof item === "string",
    );
    return {
      message: fieldMessages[0] ?? null,
      code: null,
      fieldMessages,
    };
  }

  if (rawMessage && typeof rawMessage === "object") {
    const nested = rawMessage as { code?: unknown; message?: unknown };
    return {
      message: typeof nested.message === "string" ? nested.message : null,
      code: typeof nested.code === "string" ? nested.code : null,
      fieldMessages: [],
    };
  }

  return { message: null, code: null, fieldMessages: [] };
}

function mapFieldErrors(fieldMessages: string[]): ApiFieldErrors {
  const fieldErrors: ApiFieldErrors = {};

  for (const item of fieldMessages) {
    const lower = item.toLowerCase();
    let field = "_form";

    if (lower.includes("email")) {
      field = "email";
    } else if (lower.includes("password")) {
      field = "password";
    } else if (lower.includes("display")) {
      field = "displayName";
    }

    fieldErrors[field] = [...(fieldErrors[field] ?? []), item];
  }

  return fieldErrors;
}

export function mapHttpError(status: number, body: unknown): ApiError {
  const { message, code, fieldMessages } = extractBackendPayload(body);
  const fieldErrors = mapFieldErrors(fieldMessages);

  if (status === 401) {
    if (code === "INVALID_CREDENTIALS") {
      return new ApiError({
        code: "INVALID_CREDENTIALS",
        message: "The email or password is incorrect.",
        status,
        backendCode: code,
      });
    }

    if (
      code === "REFRESH_TOKEN_REUSED" ||
      code === "REFRESH_SESSION_EXPIRED" ||
      code === "REFRESH_SESSION_REVOKED" ||
      code === "INVALID_REFRESH_TOKEN" ||
      code === "AUTHENTICATION_REQUIRED" ||
      code === "INVALID_ACCESS_TOKEN" ||
      code === "ACCESS_TOKEN_EXPIRED" ||
      code === "USER_NOT_AVAILABLE"
    ) {
      return new ApiError({
        code: "SESSION_ENDED",
        message: "Your session has ended. Sign in again.",
        status,
        backendCode: code,
      });
    }

    return new ApiError({
      code: "UNAUTHORIZED",
      message: message ?? "Authentication is required.",
      status,
      backendCode: code,
    });
  }

  if (status === 403) {
    return new ApiError({
      code: "FORBIDDEN",
      message: "You do not have permission to do that.",
      status,
      backendCode: code,
    });
  }

  if (status === 404) {
    return new ApiError({
      code: "NOT_FOUND",
      message: message ?? "The requested resource was not found.",
      status,
      backendCode: code,
    });
  }

  if (status === 409) {
    if (code === "EMAIL_ALREADY_REGISTERED") {
      return new ApiError({
        code: "EMAIL_ALREADY_REGISTERED",
        message: "An account with this email already exists.",
        status,
        fieldErrors: { email: ["An account with this email already exists."] },
        backendCode: code,
      });
    }

    return new ApiError({
      code: "CONFLICT",
      message:
        message ??
        "This action conflicts with the current state. Refresh and try again.",
      status,
      backendCode: code,
    });
  }

  if (code === "EMAIL_ALREADY_REGISTERED") {
    return new ApiError({
      code: "EMAIL_ALREADY_REGISTERED",
      message: "An account with this email already exists.",
      status,
      fieldErrors: { email: ["An account with this email already exists."] },
      backendCode: code,
    });
  }

  if (status === 400 || fieldMessages.length > 0) {
    return new ApiError({
      code: "VALIDATION",
      message: message ?? "Please check the highlighted fields.",
      status,
      fieldErrors,
      backendCode: code,
    });
  }

  if (status >= 500) {
    return new ApiError({
      code: "UNAVAILABLE",
      message: "Something went wrong. Try again.",
      status,
      backendCode: code,
    });
  }

  return new ApiError({
    code: "UNKNOWN",
    message: message ?? "Something went wrong. Try again.",
    status,
    backendCode: code,
  });
}

export function mapNetworkError(error: unknown): ApiError {
  if (error instanceof DOMException && error.name === "AbortError") {
    return new ApiError({
      code: "NETWORK",
      message: "The request was cancelled.",
      status: null,
    });
  }

  return new ApiError({
    code: "NETWORK",
    message: "We couldn’t reach BRAINZ. Check your connection and try again.",
    status: null,
  });
}
