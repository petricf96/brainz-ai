# ADR-020: Authentication and Session Management

## Status

Accepted

## Context

Protected BRAINZ APIs previously accepted client-supplied `actorUserId` / `ownerUserId` values. That is not a production trust boundary.

## Decision

- Local password authentication uses Argon2id.
- Access tokens are short-lived JWTs (`type: access`, `sub`, `sid`, issuer, audience).
- Refresh tokens are opaque, HttpOnly cookies (`brainz_refresh_token`, path `/api/auth`).
- Refresh sessions rotate immutably; reuse of a rotated token revokes the whole family.
- Protected requests validate JWT claims and confirm the referenced refresh session is still active.
- Controllers derive `AuthenticatedActor` from the guard; use cases still receive `actorUserId` derived from that principal.

## CSRF / cookie deployment assumption

Initial deployment assumes a same-site SPA with:

- `SameSite=Lax` refresh cookie
- explicit CORS origin allowlist + `credentials: true`
- access token only in `Authorization` header (never a cookie)

Cross-site cookies (`SameSite=None`) require explicit CSRF protection before acceptance.

## Frontend integration contract

- Access token: JSON response → memory → `Authorization: Bearer`
- Refresh token: HttpOnly cookie → `credentials: "include"` on `/api/auth/*`
- After access-token `401`, frontend may refresh once, then retry the original request once

## Concurrent refresh races

Two parallel refresh requests with the same cookie may cause reuse detection. Security takes priority over allowing parallel refreshes from one browser session.

## Deviations

- `POST /api/users` was replaced by `POST /api/auth/register` (passwordful). Registration still does **not** auto-create an Organization.
- Organization creation owner is the authenticated actor; `ownerUserId` was removed from the HTTP contract.
- User deletion is not implemented; schema cascades credentials/sessions on user delete for consistency.
