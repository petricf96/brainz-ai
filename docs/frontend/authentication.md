# Frontend Authentication

Practical guide to BRAINZ web authentication. Backend contract: [ADR-020](../decisions/ADR-020-authentication-and-session-management.md). Architecture: [frontend-architecture-blueprint.md](./frontend-architecture-blueprint.md).

## Route split

```text
Public (outside shell)
  /login
  /register

Authenticated (ApplicationShell)
  /
  /home
  /brains/:brainId/overview|sources|processing|proposals|memory
  /settings

Development
  /dev/tokens
```

- Unauthenticated users are redirected from the `app` layout to `/login` via `Navigate` driven by `AuthSessionProvider` status (not a second router-context auth copy).
- Authenticated users hitting `/login` or `/register` are redirected to `/home`.
- Successful login/register also navigates to `/home`. Workspace org/brain resolution happens inside the protected shell (see [workspace-context.md](./workspace-context.md)) and does not block auth completion.
- While status is `checking`, the root route renders a bootstrap screen and does not mount the shell — protected content does not flash.
- Future permission checks should wrap feature routes with the same canonical session status (or derived claims from `/auth/me`), not invent parallel identity state.

## Auth-state ownership

| Concern | Owner |
| --- | --- |
| Access token | In-memory `access-token-store` |
| Session status + current user | `AuthSessionProvider` (React context) |
| Refresh cookie | Backend HttpOnly cookie only |

`/auth/me` is loaded into the auth context. There is no second TanStack Query cache for the current user.

## Flows

### Initial page load

```text
Browser
  → POST /api/auth/refresh (cookie)
  → access token in memory
  → (user included on refresh response)
  → authenticated shell
```

If no refresh cookie / invalid session → `unauthenticated` → public routes (no alarming toast).

If network/server failure → `unavailable` → Retry.

### Login / registration

Both return `accessToken` + `user` and set the refresh cookie. Frontend stores the access token in memory and enters the app. Registration does **not** require a separate login step.

### Expired access token

```text
Protected request
  → 401
  → single-flight POST /api/auth/refresh
  → retry original request once
```

### Terminal session failure

```text
Refresh failure
  → clear access token + user
  → unauthenticated
  → /login
```

### Logout

```text
POST /api/auth/logout (credentials)
  → clear workspace selection persistence
  → clear local auth state (even if network fails)
  → QueryClient.clear()
  → /login
```

`/auth/me` remains identity-only. Workspace context is loaded separately after authentication.

## Single-flight refresh

Concurrent 401s share one in-flight refresh promise. After success, waiters retry once with the new access token. After failure, waiters fail and auth becomes unauthenticated once. The refresh endpoint itself never triggers another refresh (`retryOnUnauthorized: false`).

`refreshRequest()` is also single-flight at the module level. React StrictMode double-mounts effects in development; without this, two `/api/auth/refresh` calls race with the same cookie, the first rotates the token, and the second triggers `REFRESH_TOKEN_REUSED` (family revoked). Bootstrap and 401-driven refresh share that same gate.

## API client

`src/api/client/http-client.ts`:

- base URL from `VITE_API_BASE_URL` (empty = same-origin / Vite proxy)
- `credentials: "include"`
- Bearer injection from memory
- normalized `ApiError`
- AbortSignal support
- 204 empty bodies

Auth endpoints: `src/api/auth/auth-api.ts`.

## Environment and cookies

Local recommended setup:

1. API `AUTH_ALLOWED_ORIGINS=http://localhost:5173`
2. Web `VITE_API_BASE_URL=` (empty) + Vite proxy `/api` → `http://localhost:3000`
3. Refresh cookie: `HttpOnly`, `SameSite=Lax`, `Path=/api/auth`

Same-origin via the proxy keeps cookie behavior simple. Cross-origin absolute `VITE_API_BASE_URL=http://localhost:3000` also works when CORS credentials allow the web origin.

## Security invariants

- Access token is memory-only (never localStorage / sessionStorage / JS cookies / URLs / logs)
- Refresh token is never read by JavaScript
- Frontend never submits `actorUserId`
- User identity comes from `/api/auth/me` or auth responses — not the URL
- Login/register never attempt refresh on 401 credential failures
- Theme preference may use localStorage (`brainz.theme`) — UI preference only, not auth

## Error normalization

`ApiError` codes include `INVALID_CREDENTIALS`, `EMAIL_ALREADY_REGISTERED`, `SESSION_ENDED`, `VALIDATION`, `NETWORK`, `UNAVAILABLE`, etc. Auth forms render actionable copy; avoid toast spam for in-form errors.

## Testing

Vitest + Testing Library mock `fetch` at the network boundary. Coverage includes routing guards, login/register, bootstrap, refresh single-flight, and logout.

## Intentionally deferred

Password reset, MFA, OAuth/SSO, email verification, real org/brain loading, role management, persistent access tokens.
