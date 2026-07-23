import type {
  GetCurrentUserResponse,
  LoginRequest,
  LoginResponse,
  RefreshResponse,
  RegisterRequest,
  RegisterResponse,
} from "@brainz/contracts";
import { httpRequest } from "@/api/client/http-client";
import { setAccessToken } from "@/api/client/access-token-store";

export async function registerRequest(
  input: RegisterRequest,
  signal?: AbortSignal,
): Promise<RegisterResponse> {
  return httpRequest<RegisterResponse>("/api/auth/register", {
    method: "POST",
    body: input,
    auth: false,
    retryOnUnauthorized: false,
    signal,
  });
}

export async function loginRequest(
  input: LoginRequest,
  signal?: AbortSignal,
): Promise<LoginResponse> {
  return httpRequest<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: input,
    auth: false,
    retryOnUnauthorized: false,
    signal,
  });
}

/**
 * Module-level single-flight for refresh.
 *
 * Refresh rotates the HttpOnly cookie. Concurrent callers (React StrictMode
 * double-mount, overlapping 401 retries, bootstrap + protected request) must
 * share one network round-trip — a second call with the pre-rotation cookie
 * triggers REFRESH_TOKEN_REUSED and revokes the session family.
 *
 * AbortSignal is intentionally not accepted: cancelling one waiter must not
 * abort the shared refresh for others.
 */
let refreshInFlight: Promise<RefreshResponse> | null = null;

export async function refreshRequest(): Promise<RefreshResponse> {
  if (!refreshInFlight) {
    refreshInFlight = httpRequest<RefreshResponse>("/api/auth/refresh", {
      method: "POST",
      auth: false,
      retryOnUnauthorized: false,
    })
      .then((response) => {
        setAccessToken(response.accessToken);
        return response;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }

  return refreshInFlight;
}

export function resetRefreshInFlightForTests(): void {
  refreshInFlight = null;
}

export async function logoutRequest(signal?: AbortSignal): Promise<void> {
  await httpRequest<undefined>("/api/auth/logout", {
    method: "POST",
    auth: false,
    retryOnUnauthorized: false,
    signal,
  });
}

export async function getCurrentUserRequest(
  signal?: AbortSignal,
): Promise<GetCurrentUserResponse> {
  return httpRequest<GetCurrentUserResponse>("/api/auth/me", {
    method: "GET",
    signal,
  });
}
