# Workspace Context Read Models

Trusted organization and Brain read APIs for frontend shell bootstrap and routing.

Authoritative review: [frontend-read-model-review.md](./frontend-read-model-review.md).  
Auth session: [ADR-020](../decisions/ADR-020-authentication-and-session-management.md).

`GET /api/auth/me` remains **identity-only**. It is not workspace bootstrap.

---

## Endpoints

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/organizations` | Organizations the actor can access |
| `GET` | `/api/organizations/:organizationId/brains` | ACTIVE Brains the actor can access in that org |
| `GET` | `/api/brains/:brainId` | Concise Brain detail for route validation / breadcrumbs / overview header |

All require Bearer authentication. Actor id is never accepted from query or body.

---

## Response shapes (`@brainz/contracts`)

### Organization list item

```ts
{
  id: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  membershipRole: "OWNER" | "ADMIN" | "EDITOR" | "VIEWER";
  createdAt: string;
  updatedAt: string;
}
```

Envelope: `{ items: OrganizationListItem[] }` (no cursor; membership sets are bounded).

### Brain list item

```ts
{
  id: string;
  organizationId: string;
  name: string;
  status: "ACTIVE"; // list excludes ARCHIVED
  accessRole: "ORGANIZATION_OWNER" | "ADMIN" | "EDITOR" | "VIEWER";
  createdAt: string;
  updatedAt: string;
}
```

Envelope: `{ items: BrainListItem[] }`.

### Brain detail

```ts
{
  id: string;
  organizationId: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  accessRole: "ORGANIZATION_OWNER" | "ADMIN" | "EDITOR" | "VIEWER";
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

No Sources, runs, proposals, Memories, or memberships collections.

---

## Actor-context rules

1. Controllers take `AuthenticatedActor` from the guard.
2. Use-cases receive `actorUserId` derived from that actor only.
3. Route `organizationId` / `brainId` are never trusted without membership checks.

---

## Organization membership semantics

- Access requires an `OrganizationMembership` row for `(organizationId, userId)`.
- Membership has **no** separate lifecycle flag; presence = access.
- Organization `status` (`ACTIVE` \| `ARCHIVED`) is returned truthfully; archived orgs remain listed if membership exists.
- Ordering: `organization.name ASC`, `organization.id ASC`.

---

## Brain access semantics

Matches `BrainAccessPolicy` product rules:

| Actor | Sees Brain |
| --- | --- |
| Organization **OWNER** | All Brains in that Organization |
| Other org members | Only Brains with a `BrainMembership` for the actor |

`accessRole`:

- `ORGANIZATION_OWNER` — org OWNER bypass (not a `BrainRole` enum value)
- `ADMIN` \| `EDITOR` \| `VIEWER` — direct Brain membership role

### Archived Brains

- **List (nav):** ACTIVE only — archived Brains are excluded from primary navigation.
- **Detail:** if the actor has access, return the Brain with `status: "ARCHIVED"` and `archivedAt`.

Knowledge write/read policies still treat archived Brains as conflict (`409`) via `BrainAccessPolicy`; that is unchanged.

---

## 403 vs 404 decision

**Chosen for these workspace-context endpoints: 404 for both missing and inaccessible.**

| Case | HTTP |
| --- | --- |
| Unknown Organization (brain list) | 404 |
| Organization without membership (brain list) | 404 |
| Unknown Brain (detail) | 404 |
| Brain without access (detail) | 404 |
| Invalid UUID param | 400 |
| Unauthenticated | 401 |

**Existing Brain-scoped knowledge endpoints** still map:

- missing Brain → 404  
- access denied → **403**  
- archived → **409**

Broad knowledge-route alignment to 404 is **deferred** (follow-up). Do not weaken authorization.

---

## Ordering

| Resource | Order |
| --- | --- |
| Organizations | `name ASC`, `id ASC` |
| Brains (list) | `name ASC`, `id ASC` |

---

## Query strategy (N+1)

| Use-case | Queries |
| --- | --- |
| List organizations | 1× `organizationMembership.findMany` + nested organization select |
| List brains | 1× membership lookup + 1× `brain.findMany` (OWNER or membership-filtered) |
| Get brain | 1× brain + 1× org membership (+ optional 1× brain membership) |

No per-Brain access-policy loops. No migrations required (`userId`, `organizationId`, unique membership indexes already exist).

---

## Frontend bootstrap sequence

```text
GET /api/auth/me
  → identity only

GET /api/organizations
  → pick locally remembered org if still present, else first item

GET /api/organizations/:organizationId/brains
  → pick locally remembered brain if still present, else first item

GET /api/brains/:brainId
  → when route validation / overview header needs detail
```

Backend does **not** persist default org/Brain preference.

---

## Intentionally deferred

- Organization detail / members admin
- Brain create UI / archive commands
- Brain operational summaries
- Brain-wide ProcessingRun feed
- Activity / audit reads
- Dashboard aggregates
- Workspace bootstrap mega-endpoint
- Tenancy data inside `/auth/me`
- Knowledge-route 403→404 normalization
- Global structured error-envelope refactor
