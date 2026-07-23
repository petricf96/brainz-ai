import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  refreshRequest,
  resetRefreshInFlightForTests,
} from "@/api/auth/auth-api";
import { clearAccessToken, getAccessToken } from "@/api/client/access-token-store";
import { authTokensResponse, jsonResponse } from "@/test/auth-test-utils";

describe("refreshRequest single-flight", () => {
  beforeEach(() => {
    clearAccessToken();
    resetRefreshInFlightForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearAccessToken();
    resetRefreshInFlightForTests();
  });

  it("issues only one network refresh for concurrent callers", async () => {
    let refreshCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return jsonResponse(authTokensResponse({ accessToken: "shared-token" }));
      }),
    );

    const [a, b, c] = await Promise.all([
      refreshRequest(),
      refreshRequest(),
      refreshRequest(),
    ]);

    expect(refreshCalls).toBe(1);
    expect(a.accessToken).toBe("shared-token");
    expect(b.accessToken).toBe("shared-token");
    expect(c.accessToken).toBe("shared-token");
    expect(getAccessToken()).toBe("shared-token");
  });
});
