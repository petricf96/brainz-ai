# Workspace Dashboard

Practical reference for the organization-level Workspace Dashboard at `/home`.

Authoritative principles: [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md), [frontend-architecture-blueprint.md](./frontend-architecture-blueprint.md), [application-shell.md](./application-shell.md), [authentication.md](./authentication.md).

## Philosophy

This is an operational workspace, not a BI dashboard.

It answers:

1. What needs attention?
2. What is the system doing now?
3. What changed recently (when a truthful feed exists)?
4. What can I do next?

Quiet Confidence: calm, precise, enterprise. No vanity KPIs, charts, or decorative card grids.

## Route responsibility

| Route | Responsibility |
| --- | --- |
| `/home` | Organization-level Workspace Dashboard |
| `/brains/:brainId/overview` | Brain-specific overview (still a placeholder) |

They are not duplicates. Root `/` continues to enter the default Brain overview when a catalog default exists; otherwise `/home`.

Sidebar includes a restrained **Workspace** entry above Brains.

## Sections (priority order)

1. **Context** — organization / focused Brain + catalog honesty
2. **Attention** — pending proposals + failed source processing
3. **In progress** — sources with `PENDING` / `RUNNING` latest processing
4. **Recent sources** — newest sources list (not an audit activity feed)
5. **Quick actions** — typed links to existing Brain feature routes

Sections omit or explain themselves when data cannot be loaded truthfully.

## Backend endpoints used

| Need | Endpoint |
| --- | --- |
| Pending proposals | `GET /api/brains/:brainId/knowledge-proposals?status=PENDING_REVIEW` |
| Failed processing (via sources) | `GET /api/brains/:brainId/sources?processingStatus=FAILED` |
| Queued processing | `GET /api/brains/:brainId/sources?processingStatus=PENDING` |
| Active processing | `GET /api/brains/:brainId/sources?processingStatus=RUNNING` |
| Recent sources | `GET /api/brains/:brainId/sources?limit=8` |

All requests go through `httpRequest` (credentials + memory access token + single-flight refresh).

## Query keys

Feature-owned factories:

- `sourcesQueryKeys.list(brainId, filters)` — `features/sources/api`
- `proposalsQueryKeys.pending(brainId, limit)` — `features/proposals/api`

Convention helper: `shared/query/create-query-keys.ts`.

Do not invent alternate keys for the same resource in components.

## TanStack Query defaults

Configured in `app/providers/query-client.ts`:

- `staleTime` 30s
- `gcTime` 5m
- refetch on focus / reconnect
- retries only for network / temporary server failures
- no retries for auth, validation, forbidden, not-found, conflict
- mutations never retry globally

Auth token ownership remains outside Query. Logout clears the QueryClient.

## Caching and polling

- Attention / recent sources: normal stale-time + focus refetch
- In-progress (`PENDING` / `RUNNING`): poll every **12s** only while at least one active item exists and the document is visible
- Polling stops when idle, tab hidden, or the page unmounts

## Organization and Brain context

Org/Brain **list APIs do not exist**.

`shared/workspace/workspace-catalog.ts`:

| Mode | Behavior |
| --- | --- |
| Production | Empty catalog (no Acme / Product fakes) |
| Dev / Vitest | Optional fixtures for shell chrome only (`VITE_WORKSPACE_FIXTURES`) |
| Operational queries | Only when Brain id is a UUID (`VITE_DASHBOARD_BRAIN_ID` or future API ids) |

Fixture Brain ids are intentionally non-UUID so the dashboard does not call the API with fake ids.

## Loading / empty / partial errors

- Shell stays mounted while sections load
- Section skeletons preserve structure
- Healthy empties explain “all clear” vs setup
- One failed section shows Retry without erasing others
- No toast storms

## Responsive

- One column on small screens; Attention first
- In progress + recent sources share a row from `lg`
- Quick actions are full-width stacked buttons on mobile (`sm:grid-cols-2`)
- No hover-only affordances

## Accessibility

- `h1` page title, `h2` sections with `aria-labelledby`
- Lists are semantic `<ul>`
- Status uses text labels (color is secondary)
- Relative times expose absolute `title` / `dateTime`
- Retry controls are real buttons

## Intentionally omitted

- Charts / trends / “AI score”
- Fake activity feed (no audit read API)
- Aggregate counts beyond list page size
- Source upload / proposal review / processing controls

## Backend gaps

1. Organization list / current / detail
2. Brain list / detail
3. Brain-wide processing-run list
4. Audit / activity read API
5. Count/aggregate endpoints
6. `/auth/me` has no workspace memberships

## Future evolution

Replace the workspace catalog port with authenticated org/brain queries. Prefer a brain-scoped processing feed over filtering sources. Add a real activity section only when audit reads exist. Keep `/home` organization-level and Brain overview brain-level.
