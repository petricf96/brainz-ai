import type { AuthenticatedUser } from "@brainz/contracts";

export type AuthStatus =
  | "checking"
  | "authenticated"
  | "unauthenticated"
  | "unavailable";

export type AuthSessionValue = {
  status: AuthStatus;
  user: AuthenticatedUser | null;
  ensureReady: () => Promise<void>;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    displayName: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  retryBootstrap: () => Promise<void>;
};

export function userInitials(user: AuthenticatedUser): string {
  const parts = user.displayName.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return user.email.slice(0, 2).toUpperCase();
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}
