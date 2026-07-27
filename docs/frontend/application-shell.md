# Application Shell

Practical reference for the BRAINZ responsive application shell. Authoritative principles: [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md), [frontend-architecture-blueprint.md](./frontend-architecture-blueprint.md), [design-tokens.md](./design-tokens.md).

## Shell hierarchy

```text
ApplicationShell
├── AppSidebar (desktop, lg+)
│   ├── OrganizationSwitcher
│   ├── BrainSelector
│   ├── PrimaryNavigation
│   ├── SecondaryNavigation
│   └── UserNavigation
├── MobileNavigation (Sheet drawer, < lg)
│   └── AppSidebar (same content)
└── Main column
    ├── TopBar
    └── <main> → Route Outlet → PageContainer
```

Layout code lives under `apps/web/src/app/layout/`. UI primitives live under `apps/web/src/ui/`.

## Route hierarchy

```text
/                          → redirect → /home
/home                      → Workspace Dashboard (organization-level)
/brains/:brainId/:feature  → overview | sources | processing | proposals | memory
/brains/:brainId/sources/:sourceId → Source detail (Sources MVP)
/brains/:brainId/proposals → Knowledge Proposal queue
/brains/:brainId/proposals/:proposalId → Proposal review
/brains/:brainId/memory → Trusted Memory list
/brains/:brainId/memory/:memoryId → Memory detail
/settings                  → settings placeholder
/dev/tokens                → design-token showcase (outside shell)
```

Sidebar includes a restrained **Workspace** link to `/home`. Brain overview remains Brain-scoped and is not a duplicate of `/home`.

Breadcrumbs for proposal detail: `Org → Brain → Proposals → Review`.  
Breadcrumbs for memory detail: `Org → Brain → Memory → Detail`.  
See [knowledge-proposals.md](./knowledge-proposals.md) and [memory.md](./memory.md). Switching Brain from Source, Proposal, or Memory detail drops to that feature’s list (entity ids are not portable).


## Responsive breakpoints

| Width | Behavior |
| --- | --- |
| < 1024px (`lg`) | Sidebar hidden; hamburger opens accessible Sheet drawer |
| ≥ 1024px | Persistent 16rem (`w-64`) sidebar + main |

Tablet uses the drawer intentionally — no awkward half-desktop sidebar.

## Sidebar behavior

- Full application height, `bg-sidebar` / sidebar semantic tokens only
- Org → Brains → Features hierarchy
- Active Brain and feature use `aria-current="page"`
- Text truncates for long names
- No collapse mode (prefer polished fixed sidebar over incomplete icon rail)

## Mobile navigation

- Sheet (Radix Dialog) with focus trap, Escape, overlay, body scroll lock
- Contains full navigation hierarchy
- Closes on route selection and close control
- Trigger labeled “Open navigation”

## Page layout variants

`PageContainer` variants:

| Variant | Use |
| --- | --- |
| `standard` | Readable content (`max-w-5xl`) |
| `wide` | Tables / dense working surfaces (`max-w-[90rem]`) |
| `focused` | Narrow forms (`max-w-2xl`) |

Uses token-backed `page-padding` and safe-area bottom padding.

## Organization and Brain context

Authoritative reference: [workspace-context.md](./workspace-context.md).

- Organizations and Brains come from authenticated workspace read APIs
- `WorkspaceProvider` owns selected ids only; TanStack Query owns server data
- Active Brain and feature are derived from the URL and reconciled with accessible lists
- Switching Brain preserves the current feature route when possible
- Do not store trusted authorization data in React context or localStorage

## Accessibility

- Landmarks: `aside[aria-label=Workspace]`, `header`, `main`, feature/secondary `nav`
- Drawer: dialog semantics, focus trap, return focus
- Visible `focus-visible` rings via tokens
- Icons decorative (`aria-hidden`); controls have accessible names
- Theme control announces current preference

## Scroll behavior

One primary scroll region: `<main className="overflow-y-auto">`.

Sidebar is a full-height peer (`h-[var(--app-height)]` shell). Top bar is sticky within the main column. Avoid nested competing full-height scrollers unless a feature explicitly needs a locked pane.

## Plugging in future features

1. Add a feature module under `src/features/<name>/`.
2. Register routes as children of the `app` layout (or nest under `/brains/$brainId/...`).
3. Reuse `PageContainer` / `PageHeader`.
4. Keep nav labels in shell config (or later, server-driven nav) — do not hardcode palette classes.

## Intentionally deferred in the shell

- Organization / Brain creation UI
- Help link — external placeholder
- Feature pages — titles + surfaces only (until each feature ships)

Authenticated user comes from `/api/auth/me` (see [authentication.md](./authentication.md)). Workspace org/brain names come from workspace read APIs (see [workspace-context.md](./workspace-context.md)). Theme preference may persist in `localStorage` as a non-sensitive UI preference.
