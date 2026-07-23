/**
 * In-memory access-token store.
 * Never persist to localStorage, sessionStorage, cookies, or URLs.
 */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}
