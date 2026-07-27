import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "@/test/render-app";
import {
  authTokensResponse,
  jsonResponse,
  resetAuthTestState,
  seedAccessToken,
  testUser,
} from "@/test/auth-test-utils";
import { getAccessToken } from "@/api/client/access-token-store";
import {
  defaultWorkspaceResponses,
  TEST_BRAIN_ID,
} from "@/test/workspace-test-utils";

function mockFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
) {
  const workspace = defaultWorkspaceResponses();
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      return Promise.resolve(handler(url, init)).then((response) => {
        if (response.status !== 404) {
          return response;
        }
        const workspaceResponse = workspace(url);
        return workspaceResponse ?? response;
      });
    }),
  );
}

describe("authentication foundation", () => {
  beforeEach(() => {
    resetAuthTestState();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("redirects unauthenticated users from protected routes to login", async () => {
    mockFetch((url) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(
          { message: { code: "INVALID_REFRESH_TOKEN", message: "Invalid" } },
          401,
        );
      }

      return jsonResponse({ message: "unexpected" }, 500);
    });

    renderApp("/home");

    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: "Workspace", hidden: true }),
    ).not.toBeInTheDocument();
  });

  it("does not render the shell while auth status is checking", async () => {
    mockFetch((url) => {
      if (url.includes("/api/auth/refresh")) {
        return new Promise<Response>(() => undefined);
      }

      return jsonResponse({}, 500);
    });

    renderApp("/home");

    expect(
      await screen.findByText(/Checking your session/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: "Workspace", hidden: true }),
    ).not.toBeInTheDocument();
  });

  it("restores a session through refresh and enters the shell", async () => {
    mockFetch((url) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }

      return jsonResponse({}, 404);
    });

    renderApp(`/brains/${TEST_BRAIN_ID}/overview`);

    expect(
      await screen.findByRole("heading", { name: "Overview" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Acme Corp").length).toBeGreaterThan(0);
    expect(screen.getByText(testUser.displayName)).toBeInTheDocument();
    expect(getAccessToken()).toBe("test-access-token");
  });

  it("redirects authenticated users away from login", async () => {
    mockFetch((url) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }

      return jsonResponse({}, 404);
    });

    renderApp("/login");

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
  });

  it("shows login validation errors without calling the API", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(
          { message: { code: "INVALID_REFRESH_TOKEN", message: "Invalid" } },
          401,
        );
      }

      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/login");
    await screen.findByRole("heading", { name: "Sign in" });
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([request]) =>
        String(request).includes("/api/auth/login"),
      ),
    ).toBe(false);
  });

  it("shows registration validation for short passwords", async () => {
    const user = userEvent.setup();
    mockFetch((url) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(
          { message: { code: "INVALID_REFRESH_TOKEN", message: "Invalid" } },
          401,
        );
      }

      return jsonResponse({}, 404);
    });

    renderApp("/register");
    await screen.findByRole("heading", { name: "Create account" });
    await user.type(screen.getByLabelText("Display name"), "Filip");
    await user.type(screen.getByLabelText("Email"), "filip@example.com");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByText("Password must be at least 10 characters"),
    ).toBeInTheDocument();
  });

  it("logs in successfully and stores the access token in memory only", async () => {
    const user = userEvent.setup();
    mockFetch((url, init) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(
          { message: { code: "INVALID_REFRESH_TOKEN", message: "Invalid" } },
          401,
        );
      }

      if (url.includes("/api/auth/login") && init?.method === "POST") {
        return jsonResponse(authTokensResponse({ accessToken: "login-token" }));
      }

      return jsonResponse({}, 404);
    });

    renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await user.type(screen.getByLabelText("Email"), "filip@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBe("login-token");
    expect(window.localStorage.getItem("accessToken")).toBeNull();
    expect(window.sessionStorage.getItem("accessToken")).toBeNull();
  });

  it("shows invalid credentials on login failure", async () => {
    const user = userEvent.setup();
    mockFetch((url, init) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(
          { message: { code: "INVALID_REFRESH_TOKEN", message: "Invalid" } },
          401,
        );
      }

      if (url.includes("/api/auth/login") && init?.method === "POST") {
        return jsonResponse(
          {
            message: {
              code: "INVALID_CREDENTIALS",
              message: "Invalid email or password",
            },
          },
          401,
        );
      }

      return jsonResponse({}, 404);
    });

    renderApp("/login");
    await screen.findByRole("heading", { name: "Sign in" });
    await user.type(screen.getByLabelText("Email"), "filip@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("The email or password is incorrect."),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
  });

  it("registers successfully and enters the application", async () => {
    const user = userEvent.setup();
    mockFetch((url, init) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(
          { message: { code: "INVALID_REFRESH_TOKEN", message: "Invalid" } },
          401,
        );
      }

      if (url.includes("/api/auth/register") && init?.method === "POST") {
        return jsonResponse(
          authTokensResponse({ accessToken: "register-token" }),
          201,
        );
      }

      return jsonResponse({}, 404);
    });

    renderApp("/register");
    await screen.findByRole("heading", { name: "Create account" });
    await user.type(screen.getByLabelText("Display name"), "Filip Petrić");
    await user.type(screen.getByLabelText("Email"), "filip@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBe("register-token");
  });

  it("maps email-already-registered onto the email field", async () => {
    const user = userEvent.setup();
    mockFetch((url, init) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(
          { message: { code: "INVALID_REFRESH_TOKEN", message: "Invalid" } },
          401,
        );
      }

      if (url.includes("/api/auth/register") && init?.method === "POST") {
        return jsonResponse(
          {
            message: {
              code: "EMAIL_ALREADY_REGISTERED",
              message: "A user with this email already exists",
            },
          },
          409,
        );
      }

      return jsonResponse({}, 404);
    });

    renderApp("/register");
    await screen.findByRole("heading", { name: "Create account" });
    await user.type(screen.getByLabelText("Display name"), "Filip Petrić");
    await user.type(screen.getByLabelText("Email"), "filip@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByText("An account with this email already exists."),
    ).toBeInTheDocument();
  });

  it("logs out, clears local auth state, and returns to login", async () => {
    const user = userEvent.setup();
    const workspace = defaultWorkspaceResponses();
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);

        if (url.includes("/api/auth/refresh")) {
          return jsonResponse(authTokensResponse());
        }

        if (url.includes("/api/auth/logout") && init?.method === "POST") {
          return new Response(null, { status: 204 });
        }

        return workspace(url) ?? jsonResponse({}, 404);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/home");
    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: `Account menu for ${testUser.displayName}`,
        hidden: true,
      }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Sign out" }));

    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(
      fetchMock.mock.calls.some(([request]) =>
        String(request).includes("/api/auth/logout"),
      ),
    ).toBe(true);
  });

  it("retries a protected request once after a single shared refresh", async () => {
    seedAccessToken("expired-token");
    let refreshCount = 0;
    let meCount = 0;

    mockFetch((url, init) => {
      if (url.includes("/api/auth/refresh")) {
        refreshCount += 1;
        return jsonResponse(authTokensResponse({ accessToken: "fresh-token" }));
      }

      if (url.includes("/api/auth/me")) {
        meCount += 1;
        const authHeader = init?.headers
          ? new Headers(init.headers as HeadersInit).get("Authorization")
          : null;

        if (authHeader === "Bearer expired-token") {
          return jsonResponse(
            { message: { code: "ACCESS_TOKEN_EXPIRED", message: "expired" } },
            401,
          );
        }

        return jsonResponse({ user: testUser });
      }

      return jsonResponse({}, 404);
    });

    renderApp("/home");

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
    expect(refreshCount).toBe(1);
    expect(meCount).toBe(2);
    expect(getAccessToken()).toBe("fresh-token");
  });

  it("offers retry when bootstrap fails due to network errors", async () => {
    const user = userEvent.setup();
    let attempt = 0;

    mockFetch((url) => {
      if (url.includes("/api/auth/refresh")) {
        attempt += 1;
        if (attempt === 1) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }

        return jsonResponse(authTokensResponse());
      }

      return jsonResponse({}, 404);
    });

    renderApp("/home");

    expect(
      await screen.findByRole("heading", { name: "Cannot reach BRAINZ" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { name: "Workspace" }),
    ).toBeInTheDocument();
  });
});
describe("ApplicationShell (authenticated)", () => {
  beforeEach(() => {
    resetAuthTestState();
    mockFetch((url) => {
      if (url.includes("/api/auth/refresh")) {
        return jsonResponse(authTokensResponse());
      }

      return jsonResponse({}, 404);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAuthTestState();
  });

  it("marks the active feature navigation item", async () => {
    renderApp(`/brains/${TEST_BRAIN_ID}/sources`);

    expect(
      await screen.findByRole("heading", { name: "Sources" }),
    ).toBeInTheDocument();

    const desktopNav = screen.getByRole("complementary", {
      name: "Workspace",
      hidden: true,
    });
    const sourcesLink = within(desktopNav).getByRole("link", {
      name: "Sources",
      hidden: true,
    });

    expect(sourcesLink).toHaveAttribute("aria-current", "page");
  });

  it("closes the mobile drawer after selecting a route", async () => {
    const user = userEvent.setup();
    renderApp(`/brains/${TEST_BRAIN_ID}/overview`);

    await screen.findByRole("heading", { name: "Overview" });
    await user.click(
      screen.getByRole("button", { name: "Open navigation", hidden: true }),
    );

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("link", { name: "Processing" }));

    expect(
      await screen.findByRole("heading", { name: "Processing" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});
