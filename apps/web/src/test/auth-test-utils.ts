import type { AuthenticatedUser, AuthTokensResponse } from "@brainz/contracts";
import { clearAccessToken, setAccessToken } from "@/api/client/access-token-store";
import { resetRefreshHandlerForTests } from "@/api/client/http-client";
import { resetRefreshInFlightForTests } from "@/api/auth/auth-api";
import { clearWorkspaceSelectionStorage } from "@/test/workspace-test-utils";

export const testUser: AuthenticatedUser = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "filip@example.com",
  displayName: "Filip Petrić",
  createdAt: "2026-01-01T00:00:00.000Z",
};

export function authTokensResponse(
  overrides?: Partial<AuthTokensResponse>,
): AuthTokensResponse {
  return {
    accessToken: "test-access-token",
    accessTokenExpiresAt: "2099-01-01T00:00:00.000Z",
    user: testUser,
    ...overrides,
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function resetAuthTestState(): void {
  clearAccessToken();
  resetRefreshHandlerForTests();
  resetRefreshInFlightForTests();
  clearWorkspaceSelectionStorage(testUser.id);
}

export function seedAccessToken(token = "test-access-token"): void {
  setAccessToken(token);
}
