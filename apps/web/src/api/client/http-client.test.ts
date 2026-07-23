import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  httpRequest,
  registerRefreshHandler,
  resetRefreshHandlerForTests,
} from "@/api/client/http-client";
import { clearAccessToken, setAccessToken, getAccessToken } from "@/api/client/access-token-store";
import { jsonResponse } from "@/test/auth-test-utils";

describe("httpClient single-flight refresh", () => {
  beforeEach(() => {
    clearAccessToken();
    resetRefreshHandlerForTests();
    setAccessToken("expired");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearAccessToken();
    resetRefreshHandlerForTests();
  });

  it("shares one refresh across concurrent 401 responses", async () => {
    let refreshCalls = 0;
    let protectedCalls = 0;

    registerRefreshHandler(async () => {
      refreshCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      setAccessToken("fresh");
      return "fresh";
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        protectedCalls += 1;
        const auth = new Headers(init?.headers as HeadersInit).get("Authorization");

        if (auth === "Bearer expired") {
          return jsonResponse({ message: "expired" }, 401);
        }

        return jsonResponse({ ok: true });
      }),
    );

    const [a, b, c] = await Promise.all([
      httpRequest<{ ok: boolean }>("/api/protected"),
      httpRequest<{ ok: boolean }>("/api/protected"),
      httpRequest<{ ok: boolean }>("/api/protected"),
    ]);

    expect(a.ok && b.ok && c.ok).toBe(true);
    expect(refreshCalls).toBe(1);
    expect(protectedCalls).toBe(6); // 3 initial 401s + 3 retries
  });

  it("does not refresh recursively for the refresh endpoint", async () => {
    const refreshHandler = vi.fn(async () => "fresh");
    registerRefreshHandler(refreshHandler);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ message: "no" }, 401)),
    );

    await expect(
      httpRequest("/api/auth/refresh", {
        method: "POST",
        auth: false,
        retryOnUnauthorized: false,
      }),
    ).rejects.toBeTruthy();

    expect(refreshHandler).not.toHaveBeenCalled();
  });

  it("clears the access token when refresh fails", async () => {
    registerRefreshHandler(async () => null);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ message: "expired" }, 401)),
    );

    await expect(httpRequest("/api/protected")).rejects.toMatchObject({
      status: 401,
    });

    expect(getAccessToken()).toBeNull();
  });
});
