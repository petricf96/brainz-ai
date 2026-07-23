import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "@/api/client/access-token-store";
import { ApiError, mapHttpError, mapNetworkError } from "@/api/errors/api-error";
import { apiUrl } from "@/shared/config/env";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type HttpRequestOptions = {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  /** Attach Authorization Bearer when an access token exists. Default true. */
  auth?: boolean;
  /** Attempt refresh+retry on 401. Default true. Never enable on refresh itself. */
  retryOnUnauthorized?: boolean;
  /** Send cookies (required for refresh cookie). Default true. */
  credentials?: RequestCredentials;
  headers?: Record<string, string>;
};

type RefreshHandler = () => Promise<string | null>;

let refreshHandler: RefreshHandler | null = null;
let refreshInFlight: Promise<string | null> | null = null;

/**
 * Register the session-layer refresh implementation.
 * The HTTP client calls this once for concurrent 401s (single-flight).
 */
export function registerRefreshHandler(handler: RefreshHandler): void {
  refreshHandler = handler;
}

export function resetRefreshHandlerForTests(): void {
  refreshHandler = null;
  refreshInFlight = null;
}

export function clearRefreshHandler(): void {
  refreshHandler = null;
}

async function runSingleFlightRefresh(): Promise<string | null> {
  if (!refreshHandler) {
    return null;
  }

  if (!refreshInFlight) {
    refreshInFlight = refreshHandler().finally(() => {
      refreshInFlight = null;
    });
  }

  return refreshInFlight;
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) {
    return undefined;
  }

  const text = await response.text();
  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export async function httpRequest<T>(
  path: string,
  options: HttpRequestOptions = {},
): Promise<T> {
  const {
    method = "GET",
    body,
    signal,
    auth = true,
    retryOnUnauthorized = true,
    credentials = "include",
    headers = {},
  } = options;

  const requestHeaders: Record<string, string> = { ...headers };

  if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = getAccessToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;

  try {
    response = await fetch(apiUrl(path), {
      method,
      credentials,
      signal,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw mapNetworkError(error);
  }

  if (
    response.status === 401 &&
    retryOnUnauthorized &&
    auth &&
    refreshHandler
  ) {
    const nextToken = await runSingleFlightRefresh();

    if (!nextToken) {
      clearAccessToken();
      const failureBody = await parseBody(response);
      throw mapHttpError(401, failureBody);
    }

    setAccessToken(nextToken);

    const retryHeaders: Record<string, string> = {
      ...headers,
      Authorization: `Bearer ${nextToken}`,
    };

    if (body !== undefined) {
      retryHeaders["Content-Type"] = "application/json";
    }

    let retryResponse: Response;

    try {
      retryResponse = await fetch(apiUrl(path), {
        method,
        credentials,
        signal,
        headers: retryHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      throw mapNetworkError(error);
    }

    const retryBody = await parseBody(retryResponse);

    if (!retryResponse.ok) {
      throw mapHttpError(retryResponse.status, retryBody);
    }

    return retryBody as T;
  }

  const parsed = await parseBody(response);

  if (!response.ok) {
    throw mapHttpError(response.status, parsed);
  }

  return parsed as T;
}

export function assertNeverUnauthorizedLoop(error: unknown): void {
  if (error instanceof ApiError && error.code === "UNAUTHORIZED") {
    clearAccessToken();
  }
}
