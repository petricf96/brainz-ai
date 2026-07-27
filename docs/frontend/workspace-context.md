# Workspace Context

Trusted Organization and Brain selection for the authenticated Application Shell.

Authoritative backend contracts: [workspace-context-read-models.md](../backend/workspace-context-read-models.md), [frontend-read-model-review.md](../backend/frontend-read-model-review.md).  
Related: [application-shell.md](./application-shell.md), [workspace-dashboard.md](./workspace-dashboard.md), [authentication.md](./authentication.md), [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md).

`GET /api/auth/me` remains **identity-only**. It is not workspace bootstrap.

---

## API endpoints

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/organizations` | Accessible Organizations for the actor |
| `GET` | `/api/organizations/:organizationId/brains` | ACTIVE accessible Brains in that Organization |
| `GET` | `/api/brains/:brainId` | Brain detail for route validation / archived state / overview |

Typed clients: `apps/web/src/api/workspace/workspace-api.ts`.  
All calls use centralized `httpRequest` (credentials + access token + refresh).

---

## Query keys

Feature-owned keys in `features/workspace/api/workspace-query-keys.ts`:

```ts
workspaceQueryKeys.all
workspaceQueryKeys.organizations()
workspaceQueryKeys.organization(organizationId) // reserved for future scoped reads
workspaceQueryKeys.brains(organizationId)
workspaceQueryKeys.brain(brainId)
```

TanStack Query owns server state. Components do not invent alternate key conventions.

---

## Ownership split

| Concern | Owner |
| --- | --- |
| Organization / Brain API data | TanStack Query |
| Selected `organizationId` / `brainId` | `WorkspaceProvider` (client preference) |
| Access roles / names / status | Query responses only — never persisted |
| Auth session / access token | Auth session layer (outside Query) |

Do not store Organization or Brain objects in localStorage.

---

## Persistence

Versioned, user-scoped key:

```text
brainz.workspace-selection.v1.<userId>
```

Payload:

```ts
{ organizationId: string | null; brainId: string | null }
```

Ids are preferences only. After load they are always validated against accessible lists.

On logout (ApplicationShell account menu):

1. Auth session clears
2. Clear persisted selection for that user id (`brainz.workspace-selection.v1.<userId>`)
3. Existing `QueryClient.clear()` remains

`WorkspaceProvider` unmounts with the authenticated layout, so storage must be cleared explicitly at logout (not only via an in-provider effect).

---

## Bootstrap sequence

```text
Authenticated session
→ GET /api/organizations
→ resolve selected Organization
→ GET /api/organizations/:organizationId/brains
→ resolve selected Brain
→ run Brain-scoped operational queries
```

Post-login and root `/` navigate to `/home`. Workspace resolution happens inside the protected shell and does not block authentication completion.

---

## Organization resolution

After Organizations load:

1. No Organizations → clear stored ids → `no-organizations` (do not request Brains)
2. Stored Organization still in list → keep it
3. Otherwise → select first backend-ordered Organization and clear Brain selection

---

## Brain resolution

After Brains for the selected Organization load:

1. No ACTIVE Brains → clear Brain id → `no-brains`
2. Stored Brain exists in list, belongs to selected Organization, and is ACTIVE → keep it
3. Otherwise → select first backend-ordered Brain

Changing Organization clears Brain until the new list resolves. A Brain from a previous Organization is never retained unless it appears in the newly loaded list.

---

## Direct-route synchronization

Opening `/brains/:brainId/...`:

| Case | Behavior |
| --- | --- |
| Active Brain in current Organization | Select it; keep route |
| Active Brain in another accessible Organization | Switch Organization, load Brains, select Brain; keep route |
| Archived but accessible | Detail query confirms archive; overview may show archived UI; operational features redirect to overview; switcher keeps ACTIVE Brains only |
| Missing / inaccessible (404) | Truthful unavailable state; do not silently replace URL with another Brain |

---

## Archived Brain handling

Brain navigation lists exclude ARCHIVED (backend contract).

- Overview may display archived state via `GET /api/brains/:brainId`
- Operational routes (`sources`, `processing`, `proposals`, `memory`) redirect to overview
- Selection preference is not forced onto an archived Brain

---

## Loading / empty / error states

Derived `WorkspaceState` statuses:

- `loading-organizations` / `organizations-error` / `no-organizations`
- `loading-brains` / `brains-error` / `no-brains`
- `ready`

Shell keeps structure; switchers show restrained skeletons or Retry. Dashboard does not run operational queries until `ready`.

Zero Organizations or zero Brains are valid product states — not thrown errors.

---

## Removed fixtures / env variables

Removed from runtime:

- `VITE_DASHBOARD_BRAIN_ID`
- `VITE_WORKSPACE_FIXTURES`
- production / development workspace catalog fixtures (Acme / Product fake ids)

Tests use typed factories in `apps/web/src/test/workspace-test-utils.ts`.

---

## Intentionally deferred

- Organization / Brain creation UI
- Member management
- Server-persisted default Organization / Brain
- Expanded `/auth/me`
- Aggregate workspace bootstrap endpoint
- Sources feature UI (beyond dashboard operational lists)
- Cross-tab realtime selection sync (optional `storage` listener not required)

---

## Code map

| Area | Path |
| --- | --- |
| HTTP API | `apps/web/src/api/workspace/workspace-api.ts` |
| Query keys / options | `apps/web/src/features/workspace/api/` |
| Selection resolution | `apps/web/src/features/workspace/model/` |
| Provider | `apps/web/src/features/workspace/session/workspace-provider.tsx` |
| Route gate | `apps/web/src/features/workspace/components/brain-route-gate.tsx` |
| Docs (this file) | `docs/frontend/workspace-context.md` |
