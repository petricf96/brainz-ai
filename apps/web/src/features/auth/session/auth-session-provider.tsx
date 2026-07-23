import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AuthenticatedUser } from "@brainz/contracts";
import {
  getCurrentUserRequest,
  loginRequest,
  logoutRequest,
  refreshRequest,
  registerRequest,
} from "@/api/auth/auth-api";
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "@/api/client/access-token-store";
import { registerRefreshHandler } from "@/api/client/http-client";
import { ApiError, isApiError } from "@/api/errors/api-error";
import type {
  AuthSessionValue,
  AuthStatus,
} from "@/features/auth/session/auth-session.types";

const AuthSessionContext = createContext<AuthSessionValue | null>(null);

/**
 * Canonical auth ownership:
 * - Access token: memory store (`access-token-store`)
 * - Session status + current user: this React context
 * - `/auth/me` is fetched into this context (not a separate Query cache)
 */
export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const readyResolversRef = useRef<Array<() => void>>([]);

  const markReady = useCallback(() => {
    const resolvers = readyResolversRef.current;
    readyResolversRef.current = [];
    for (const resolve of resolvers) {
      resolve();
    }
  }, []);

  const ensureReady = useCallback((): Promise<void> => {
    if (status !== "checking") {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      readyResolversRef.current.push(resolve);
    });
  }, [status]);

  const establishSession = useCallback(
    (nextUser: AuthenticatedUser, token: string) => {
      setAccessToken(token);
      setUser(nextUser);
      setStatus("authenticated");
      markReady();
    },
    [markReady],
  );

  const clearSession = useCallback(
    (next: AuthStatus = "unauthenticated") => {
      clearAccessToken();
      setUser(null);
      setStatus(next);
      markReady();
    },
    [markReady],
  );

  const bootstrap = useCallback(async () => {
    setStatus("checking");
    setUser(null);

    try {
      if (!getAccessToken()) {
        try {
          const refreshed = await refreshRequest();
          establishSession(refreshed.user, refreshed.accessToken);
          return;
        } catch (error) {
          if (
            isApiError(error) &&
            (error.code === "NETWORK" || error.code === "UNAVAILABLE")
          ) {
            clearSession("unavailable");
            return;
          }

          clearSession("unauthenticated");
          return;
        }
      }

      const me = await getCurrentUserRequest();
      setUser(me.user);
      setStatus("authenticated");
      markReady();
    } catch (error) {
      if (
        isApiError(error) &&
        (error.code === "NETWORK" || error.code === "UNAVAILABLE")
      ) {
        clearSession("unavailable");
        return;
      }

      clearSession("unauthenticated");
    }
  }, [clearSession, establishSession, markReady]);

  useEffect(() => {
    let cancelled = false;

    registerRefreshHandler(async () => {
      try {
        const refreshed = await refreshRequest();
        if (!cancelled) {
          setAccessToken(refreshed.accessToken);
          setUser(refreshed.user);
          setStatus("authenticated");
        }
        // Even if this mount was cancelled (StrictMode), return the token so
        // waiters that joined the single-flight refresh still succeed.
        return refreshed.accessToken;
      } catch {
        if (!cancelled) {
          clearAccessToken();
          setUser(null);
          setStatus("unauthenticated");
        }
        return null;
      }
    });

    void (async () => {
      setStatus("checking");
      setUser(null);

      try {
        if (!getAccessToken()) {
          try {
            // Single-flight: StrictMode remount shares this refresh call.
            const refreshed = await refreshRequest();
            if (cancelled) {
              return;
            }
            establishSession(refreshed.user, refreshed.accessToken);
            return;
          } catch (error) {
            if (cancelled) {
              return;
            }

            if (
              isApiError(error) &&
              (error.code === "NETWORK" || error.code === "UNAVAILABLE")
            ) {
              clearSession("unavailable");
              return;
            }

            clearSession("unauthenticated");
            return;
          }
        }

        const me = await getCurrentUserRequest();
        if (cancelled) {
          return;
        }
        setUser(me.user);
        setStatus("authenticated");
        markReady();
      } catch (error) {
        if (cancelled) {
          return;
        }

        if (
          isApiError(error) &&
          (error.code === "NETWORK" || error.code === "UNAVAILABLE")
        ) {
          clearSession("unavailable");
          return;
        }

        clearSession("unauthenticated");
      }
    })();

    return () => {
      cancelled = true;
    };
    // Mount-once bootstrap. StrictMode double-invoke is safe because
    // refreshRequest() is module-level single-flight.
  }, []);

  const login = useCallback(
    async (input: { email: string; password: string }) => {
      const result = await loginRequest(input);
      establishSession(result.user, result.accessToken);
    },
    [establishSession],
  );

  const register = useCallback(
    async (input: {
      email: string;
      password: string;
      displayName: string;
    }) => {
      const result = await registerRequest(input);
      establishSession(result.user, result.accessToken);
    },
    [establishSession],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // Local logout still proceeds when the network is unreachable.
    } finally {
      clearSession("unauthenticated");
    }
  }, [clearSession]);

  const retryBootstrap = useCallback(async () => {
    await bootstrap();
  }, [bootstrap]);

  const value = useMemo<AuthSessionValue>(
    () => ({
      status,
      user,
      ensureReady,
      login,
      register,
      logout,
      retryBootstrap,
    }),
    [status, user, ensureReady, login, register, logout, retryBootstrap],
  );

  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionValue {
  const value = useContext(AuthSessionContext);

  if (!value) {
    throw new Error("useAuthSession must be used within AuthSessionProvider");
  }

  return value;
}

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  return fallback;
}
