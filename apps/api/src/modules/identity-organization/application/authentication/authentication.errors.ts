export class AuthenticationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AuthenticationError";
  }
}

export class EmailAlreadyRegisteredError extends AuthenticationError {
  constructor() {
    super("EMAIL_ALREADY_REGISTERED", "A user with this email already exists");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class InvalidCredentialsError extends AuthenticationError {
  constructor() {
    super("INVALID_CREDENTIALS", "Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

export class AuthenticationRequiredError extends AuthenticationError {
  constructor() {
    super("AUTHENTICATION_REQUIRED", "Authentication is required");
    this.name = "AuthenticationRequiredError";
  }
}

export class InvalidAccessTokenError extends AuthenticationError {
  constructor(message = "Invalid access token") {
    super("INVALID_ACCESS_TOKEN", message);
    this.name = "InvalidAccessTokenError";
  }
}

export class AccessTokenExpiredError extends AuthenticationError {
  constructor() {
    super("ACCESS_TOKEN_EXPIRED", "Access token has expired");
    this.name = "AccessTokenExpiredError";
  }
}

export class InvalidRefreshTokenError extends AuthenticationError {
  constructor(message = "Invalid refresh token") {
    super("INVALID_REFRESH_TOKEN", message);
    this.name = "InvalidRefreshTokenError";
  }
}

export class RefreshSessionExpiredError extends AuthenticationError {
  constructor() {
    super("REFRESH_SESSION_EXPIRED", "Refresh session has expired");
    this.name = "RefreshSessionExpiredError";
  }
}

export class RefreshSessionRevokedError extends AuthenticationError {
  constructor() {
    super("REFRESH_SESSION_REVOKED", "Refresh session has been revoked");
    this.name = "RefreshSessionRevokedError";
  }
}

export class RefreshTokenReusedError extends AuthenticationError {
  constructor() {
    super(
      "REFRESH_TOKEN_REUSED",
      "Refresh token reuse was detected and the session family was revoked",
    );
    this.name = "RefreshTokenReusedError";
  }
}

export class UserNotAvailableError extends AuthenticationError {
  constructor() {
    super("USER_NOT_AVAILABLE", "User is not available");
    this.name = "UserNotAvailableError";
  }
}

export class InvalidRegistrationInputError extends AuthenticationError {
  constructor(message: string) {
    super("INVALID_REGISTRATION_INPUT", message);
    this.name = "InvalidRegistrationInputError";
  }
}
