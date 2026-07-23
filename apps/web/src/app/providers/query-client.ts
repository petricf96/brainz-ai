import { QueryClient } from "@tanstack/react-query";
import { isApiError } from "@/api/errors/api-error";

function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) {
    return false;
  }

  if (!isApiError(error)) {
    return true;
  }

  if (
    error.code === "UNAUTHORIZED" ||
    error.code === "SESSION_ENDED" ||
    error.code === "INVALID_CREDENTIALS" ||
    error.code === "FORBIDDEN" ||
    error.code === "VALIDATION" ||
    error.code === "NOT_FOUND" ||
    error.code === "CONFLICT" ||
    error.code === "EMAIL_ALREADY_REGISTERED"
  ) {
    return false;
  }

  return error.code === "NETWORK" || error.code === "UNAVAILABLE";
}

/**
 * Shared QueryClient defaults for authenticated server state.
 * Access-token / refresh coordination stays in the auth HTTP layer.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
