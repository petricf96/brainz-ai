# Frontend Architecture Blueprint

Canonical reference for how the BRAINZ web application is organized, where code belongs, and how features must be implemented.

This document is architecture only. It does not prescribe implementation snippets, library APIs, or component code. UX and visual principles live in [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md). Authentication session contracts live in [ADR-020](../decisions/ADR-020-authentication-and-session-management.md).

**Stack (current):** React 19, Vite, TypeScript, TanStack Router, TanStack Query, Tailwind CSS v4, shadcn/ui, React Hook Form, Zod, TanStack Table, Lucide Icons.

Architecture decisions in this blueprint must remain valid even if individual libraries are replaced. Prefer timeless ownership and dependency rules over framework-specific idioms.

---

## Goals

The frontend must remain:

| Goal | Meaning |
| --- | --- |
| **Scalable** | New domains add folders, not sprawl across unrelated areas |
| **Modular** | Features are independently understandable and reviewable |
| **Feature-oriented** | Code groups around product capability, not file type |
| **Navigable** | A developer can find ownership in seconds |
| **Testable** | Boundaries allow unit, component, and integration tests without climbing the whole tree |
| **Evolvable** | Design system, API clients, and features can change without rewrite |
| **Themeable** | Appearance is controlled through centralized semantic tokens |
| **Redesignable** | Visual language can change without rewriting feature code |
| **Mobile-first** | Layouts and workflows are designed for small screens, then enhanced |
| **Touch-friendly** | Primary actions and targets work comfortably without a precision pointer |
| **Mobile-complete** | Fully usable in a mobile browser without a future native application |

Explicitly avoid:

- Components dumping grounds (`components/` full of unrelated screens)
- Utils dumping grounds (`utils/` as a junk drawer)
- Circular dependencies between features, shared, and UI
- Global state for server data
- Business logic inside design-system primitives

The frontend should reflect the same engineering quality as the backend: DDD-aligned modular monolith, clear application boundaries, and disciplined ownership.

---

## 1. Overall architecture

The application is a **feature-oriented modular SPA**.

Organization mirrors product domains (Auth, Organization, Brains, Sources, Processing, Proposals, Memories), not technical layers alone. Cross-cutting concerns (HTTP transport, auth session, design system, shared primitives) live outside features and are imported inward.

### Why features, not component types

Grouping by `buttons/`, `forms/`, `tables/`, or `pages/` collapses ownership. Two developers changing “tables” fight over unrelated domains. Feature folders keep routes, queries, schemas, and UI for one capability together — the same reason the backend uses bounded contexts.

Technical folders (`ui/`, `api/`, `shared/`) exist only for true cross-cutting code. If a piece of code has a single feature owner, it belongs in that feature.

### Conceptual layers

```text
app/          → composition: shell, providers, route tree
features/     → product capabilities (ownership units)
api/          → HTTP transport + auth session plumbing
shared/       → cross-feature primitives (no product workflow)
ui/           → design-system components (no business logic)
assets/       → static media
```

Data flow for a typical screen:

```text
Route (feature)
  → Query / Mutation (feature + api)
  → View components (feature)
  → Design-system primitives (ui)
```

---

## 2. Source folder structure

Proposed top-level layout under `apps/web/src`:

```text
src/
├── app/
│   ├── providers/
│   ├── router/
│   ├── layouts/
│   └── styles/
├── features/
│   ├── auth/
│   ├── organization/
│   ├── brains/
│   ├── sources/
│   ├── processing/
│   ├── proposals/
│   ├── memories/
│   └── …
├── shared/
│   ├── config/
│   ├── constants/
│   ├── hooks/
│   ├── lib/
│   ├── types/
│   └── utils/
├── ui/
│   ├── primitives/
│   ├── forms/
│   ├── table/
│   ├── feedback/
│   └── layout/
├── api/
│   ├── client/
│   ├── auth/
│   ├── errors/
│   └── …
└── assets/
```

### Responsibilities

| Directory | Responsibility |
| --- | --- |
| **`app/`** | Application composition only: root providers, router registration, shell layouts, global styles. No feature business rules. |
| **`features/`** | Product capabilities. Each feature owns its screens, routes, domain hooks, queries, mutations, schemas, and types. |
| **`shared/`** | Truly cross-feature utilities and primitives with **no** feature workflow knowledge. |
| **`ui/`** | Reusable design-system building blocks. Visual and interaction primitives only. |
| **`api/`** | HTTP client, credentials policy, auth token/refresh plumbing, error mapping, and thin transport helpers. Feature-specific endpoint modules may live here or under the feature — see §6. |
| **`assets/`** | Static images, fonts, and other non-code assets. |

Feature names should track product language and, where practical, backend bounded contexts. Prefer `proposals` over vague names like `review` or `ai`.

---

## 3. Feature modules

A feature is the unit of ownership.

### What each feature owns

```text
features/<name>/
├── components/     # Feature UI (screens, sections, feature-specific widgets)
├── routes/         # Route definitions and page entry points for this feature
├── hooks/          # Feature-local hooks (orchestration, derived UI state)
├── services/       # Pure domain helpers / mappers (no React)
├── queries/        # TanStack Query definitions (keys + query options)
├── mutations/      # Mutation definitions and cache update strategies
├── schemas/        # Zod schemas for forms and client-side validation
└── types/          # Feature TypeScript types not already provided by contracts
```

Not every feature needs every folder on day one. Create folders when they earn their place. Do not pre-create empty scaffolding for aesthetics.

### Ownership model

- **One feature owns one capability.** Cross-feature reuse requires promotion to `shared/` or `ui/`, or an explicit public export from a feature that others may depend on sparingly.
- **Prefer feature-local.** A proposal list table toolbar belongs in `features/proposals`, not `shared`.
- **Routes live with the feature.** The app router composes feature route trees; it does not own page internals.
- **Contracts come from `@brainz/contracts`.** Feature types refine or compose contracts; they do not redefine API payloads differently from the shared package.
- **Features do not import other features’ internals.** If Feature A needs Feature B’s public surface, expose a narrow public module (or move shared logic down). Avoid deep relative imports across feature trees.

---

## 4. Shared

`shared/` holds code used by **two or more features** that is still domain-agnostic or lightly cross-cutting.

### Belongs in shared

| Area | Examples of intent |
| --- | --- |
| **hooks** | Generic hooks (media query, previous value, debounce) with no product meaning |
| **utils** | Pure helpers (formatting dates, IDs, clipboard) without feature rules |
| **config** | Env-derived config, app constants wiring |
| **constants** | Cross-app constants (pagination defaults, query stale times policy defaults) |
| **types** | Truly global TypeScript helpers |
| **lib** | Small library adapters that are not HTTP transport (date lib wrappers, etc.) |

### Must never go into shared

- Feature screens or route pages
- API calls for a single domain
- Query keys for a single domain
- Business rules (“can approve proposal”)
- Components that encode product workflow
- “Maybe someone will reuse this later” speculative utilities

**Promotion rule:** start feature-local. Move to `shared/` only after a second feature needs the same abstraction and the abstraction has no feature-specific language.

---

## 5. UI (design system)

`ui/` contains **reusable design-system components only**.

### Allowed

- Primitives: button, input, select, dialog, dropdown, tooltip, tabs
- Composition patterns: form field shell, data table chrome, page header layout, empty state shell, skeleton
- Visual tokens consumption via Tailwind / design tokens
- Accessibility behavior inherent to the control

### Forbidden

- Business logic
- API calls
- Feature knowledge (Brain IDs, proposal status rules, org roles)
- Direct TanStack Query usage
- Product copy that assumes a specific workflow (prefer slots / children for copy)

`ui/` components receive data and callbacks via props. They do not know where data came from. This keeps the design system replaceable and keeps ADR-021’s Quiet Confidence enforceable in one place.

---

## 6. API layer

The API layer is the frontend’s transport and session boundary with the Nest modular monolith.

### Organization

```text
api/
├── client/          # Base HTTP client, base URL, credentials, headers
├── auth/            # Access-token memory, refresh single-flight, logout hooks
├── errors/          # Error types + mapping from HTTP responses
└── <domain>/        # Optional thin endpoint modules (or colocated under features)
```

### Principles

| Concern | Rule |
| --- | --- |
| **HTTP clients** | One shared client with auth injection. Domain modules call the client; they do not invent parallel fetch stacks. |
| **Feature APIs** | Endpoint functions are thin: path, method, body, typed response. No UI. Prefer aligning with `@brainz/contracts`. |
| **Authentication** | Access token in memory → `Authorization: Bearer`. Refresh via HttpOnly cookie with `credentials: "include"` on auth endpoints (ADR-020). |
| **Error mapping** | Map HTTP status and API error bodies into a small set of frontend error kinds (unauthorized, forbidden, not found, validation, conflict, unavailable, unknown). |
| **Contracts** | Request/response shapes come from `@brainz/contracts` (or generated equivalents). Do not silently diverge. |

Feature query/mutation modules call API functions; React components do not call `fetch` directly.

---

## 7. Routing

Routing uses TanStack Router, organized by composition rather than a single flat route file.

### Organization

- **`app/router`** — route tree assembly, type registration, router instance
- **`app/layouts`** — application shell, authenticated shell, public shell
- **`features/*/routes`** — feature route modules composed into the tree

### Route categories

| Category | Intent |
| --- | --- |
| **Public routes** | Login, register, and other unauthenticated entry points |
| **Protected routes** | Require authenticated session; redirect to login when absent |
| **Application shell** | Persistent chrome: sidebar, org/brain switcher, user menu |
| **Nested layouts** | Organization layout → Brain layout → feature pages |
| **Workspace routes** | URL hierarchy mirrors ADR-021: Organization → Brain → Feature |

Workspace URLs should make Brain context explicit. Deep links must restore Organization/Brain/Feature orientation. Feature pages never assume “whatever brain was last selected” without URL representation.

Route loaders may prefetch critical queries; they must not become a second business layer.

---

## 8. Authentication

Session behavior follows ADR-020. Architecture responsibilities:

| Concern | Architecture |
| --- | --- |
| **Access token** | Held in memory only. Attached as `Authorization: Bearer`. Never persisted to `localStorage` / `sessionStorage`. |
| **Refresh cookie** | HttpOnly cookie managed by the API. Browser sends it only to auth refresh endpoints with credentials included. |
| **Single-flight refresh** | Concurrent `401`s share one in-flight refresh. Parallel refreshes risk refresh-token reuse detection and family revocation. |
| **Automatic retry** | After a successful refresh, retry the original failed request **once**. Do not create refresh loops. |
| **Logout** | Clears in-memory access token, calls logout endpoint to revoke refresh session, redirects to public auth routes, clears user-scoped client cache. |
| **Session expiration** | If refresh fails, treat session as ended: clear memory token, redirect to login, preserve return URL when safe. |

Auth UI lives in `features/auth`. Auth transport/session plumbing lives in `api/auth`. Protected route gates live in the router/shell composition, not inside random feature components.

---

## 9. State management

State has a home. Choosing the wrong home is a defect.

| Kind | Belongs in | Examples |
| --- | --- | --- |
| **Server state** | TanStack Query | Sources list, proposal detail, current user, brain membership |
| **URL state** | Router search / params | Pagination, sort, filters, selected Brain ID, tabs that must be shareable |
| **Local component state** | `useState` / component-local | Open dialog, ephemeral hover, uncontrolled draft before submit decision |
| **Context** | Rare, structural | Theme, auth session handle, design density — only if prop drilling is structurally painful |
| **Derived state** | Compute during render or via selectors | Filtered rows from query data + URL filters; do not duplicate into new stores |

### Must never become Context

- Server entities and lists
- Form values for a single screen
- Table selection for a single table
- “Global app store” for convenience
- Cache of API responses (Query owns that)

If data comes from the API, Query owns it. If it must be shareable via link, the URL owns it. If it is ephemeral UI chrome, local state owns it.

---

## 10. Server state

TanStack Query is the server-state system.

### Query keys

- Hierarchical, serializable, and feature-owned
- Include scope identifiers (organizationId, brainId, entityId, filters)
- Stable factories live next to the feature’s queries module

### Cache ownership

- The feature that owns the resource owns its query keys and invalidation rules
- No feature may invent alternate keys for the same resource

### Invalidations

- Mutations invalidate or update the keys they make stale
- Prefer precise invalidation over blanket `invalidateQueries()` of the entire cache
- Cross-feature invalidation is allowed when a mutation changes another feature’s resource — document that coupling in the mutation module

### Prefetching

- Prefetch on intent (hover, route load) for high-probability next views
- Prefetch must use the same query options as the destination screen

### Optimistic updates

- Use only when failure rollback is clear and UX benefit is real (e.g., approve/reject with immediate list movement)
- Always define rollback on error
- Prefer server confirmation for high-stakes knowledge mutations when correctness matters more than snappiness

### Background refetch

- Default to sensible stale times for enterprise SaaS
- Refetch on focus for operational lists where freshness matters (processing status, proposals awaiting review)
- Avoid aggressive polling unless the product explicitly requires near-real-time; prefer event-driven refresh later if introduced

---

## 11. Forms

Standard form stack:

| Layer | Role |
| --- | --- |
| **React Hook Form** | Field state, submission, dirty/touched |
| **Zod** | Schema validation (client) aligned with API constraints where possible |
| **Field components** | `ui/` primitives composed into labeled fields; feature forms compose those fields |
| **Validation** | Client validation before submit; schemas live in the feature |
| **Server errors** | Map API validation/conflict errors onto fields or form-level messages; never swallow silently |

Forms live in features. Shared field primitives live in `ui/`. Do not build a parallel form system per feature.

---

## 12. Tables

Tables are **first-class citizens** (ADR-021). They are the primary working surface for sources, runs, proposals, memories, and members.

### Required behaviors (as applicable)

| Behavior | Expectation |
| --- | --- |
| **Sorting** | Visible active sort; sync with URL when the view is shareable |
| **Filtering** | Active filters visible and clearable |
| **Pagination** | Predictable page/cursor model matching API contracts |
| **Bulk actions** | Selection required; actions disabled until valid |
| **Loading** | Skeleton/placeholder preserving layout |
| **Empty** | Explain why empty + next action |
| **Errors** | Actionable retry/recovery |
| **Selection** | Explicit, keyboard-accessible |
| **Keyboard** | Row focus/activation where density warrants |

### Architecture split

- **`ui/table`** — reusable table chrome, header stickiness helpers, empty/loading slots
- **Feature tables** — column definitions, row actions, query wiring, bulk mutation wiring

TanStack Table is the standard headless engine. Features define columns; they do not fork unrelated table libraries.

Mobile representations are mandatory and explicit — see §22. Do not default to horizontal scrolling as the mobile strategy.

---

## 13. Error handling

| Class | Handling |
| --- | --- |
| **API errors** | Mapped in `api/errors`; presented as actionable UI copy (ADR-021) |
| **Unexpected errors** | Boundary at app/feature shell; recover or offer reload; log for diagnostics |
| **404** | Dedicated not-found within workspace context when possible |
| **403** | Clear permission explanation; no fake empty data |
| **401** | Trigger refresh flow; if refresh fails, end session and redirect |
| **Offline** | Detect and show durable messaging; queue retries only when safe |
| **Retry UX** | Explicit retry for failed queries/mutations; avoid infinite silent retries |
| **Toasts** | For confirmations and non-blocking failures after an action; not for every load error (inline/empty preferred for page-level failures) |

Do not show raw stack traces or internal error codes as primary user copy.

---

## 14. Loading UX

| Pattern | When |
| --- | --- |
| **Skeletons** | Initial page/table loads where layout is known |
| **Optimistic loading** | Only with clear rollback (see §10) |
| **Progress indicators** | Long-running user-initiated actions (submit source, approve batch) |
| **Background loading** | Subtle indicators for refetch; do not replace the whole page if data already exists |

Preserve layout stability. Avoid content jumping between spinner and final table. Processing pipelines should surface status in the workspace (ADR-021), not only as a global spinner.

---

## 15. Design system integration

### shadcn/ui role

shadcn provides accessible primitives that are copied/adapted into `ui/`. It is a starting kit, not an unbounded import surface scattered across features.

### Wrapper philosophy

- Own the public component API in `ui/`
- Features import from `@/ui/...` (or equivalent), not from raw scattered primitive paths inconsistently
- Wrap when you need: consistent variants, product tokens, accessibility defaults, or ADR-021 density/behavior
- Do not wrap purely to add indirection with no product value

### When to wrap

Wrap when multiple features need the same opinionated behavior (button variants, form field layout, dialog patterns, table chrome). Leave one-off compositions in the feature.

### Business logic rule

Business logic never enters `ui` components. Role checks, Brain access, proposal transitions, and API calls stay in features (or shared policy helpers if truly cross-cutting). `ui` remains visually intelligent and domain ignorant.

### Token binding

`ui/` primitives bind variants to semantic tokens only. Palette values and theme definitions live in the global token layer (see §21). Features consume semantic utilities exposed through `ui` and Tailwind theme mapping — never raw palette classes.

---

## 16. Naming conventions

| Kind | Convention |
| --- | --- |
| **Components** | `PascalCase`. Name by role: `ProposalReviewHeader`, not `Header2`. |
| **Hooks** | `use` + camelCase: `useProposalList`, `useApproveProposal`. |
| **Files** | Match primary export. Prefer `proposal-review-header.tsx`, `use-proposal-list.ts`. |
| **Folders** | `kebab-case` for multi-word feature/dir names. |
| **Query keys** | Factory functions: `proposalKeys.list(brainId, filters)`. |
| **Mutations** | Verb-led: `useApproveProposalMutation`, `approveProposal`. |
| **Routes** | Product language in paths; Brain-scoped segments explicit. |
| **Types** | `PascalCase` types/interfaces; prefer contract types from `@brainz/contracts`. |
| **Schemas** | `camelCase` + `Schema` suffix or feature-prefixed: `loginFormSchema`. |

Be consistent within a feature. Prefer clarity over brevity.

---

## 17. Dependency rules

Allowed dependency direction:

```text
app/        → features/, api/, shared/, ui/
features/   → api/, shared/, ui/
api/        → shared/   (and contracts package)
shared/     → ui/       (sparingly; prefer ui with no shared dependency when possible)
ui/         → (design tokens / icons only; no features, no api)
```

### Hard rules

- **`ui/` never imports `features/` or `api/`**
- **`shared/` never imports `features/`**
- **Features do not import other features’ private internals**
- **No circular imports** across these boundaries
- Prefer importing contracts from `@brainz/contracts` rather than duplicating DTOs
- **Feature modules must not own global visual values.** Features may consume semantic tokens and approved component variants, but must not define competing color systems, breakpoint systems, or typography scales.

Enforce via code review and, when practical, lint boundaries (e.g. dependency-cruiser / ESLint restrictions). Architecture without enforcement decays.

---

## 18. Testing strategy

### Philosophy

Test behavior at the lowest layer that gives confidence. Mirror backend discipline: pure logic is cheap to test; full browser paths are expensive and reserved for critical journeys.

### Pyramid

```text
        E2E  (few)
     Integration  (some)
   Component  (targeted)
Unit / pure  (many)
```

| Layer | What |
| --- | --- |
| **Unit** | Schemas, mappers, error mapping, query key factories, pure services |
| **Component** | Feature sections and `ui` primitives: interactions, a11y roles, empty/error slots |
| **Integration** | Page + Query client + mocked API: load, mutate, invalidate, auth gate |
| **E2E** | Critical paths only: login, org/brain enter, submit source, review proposal — including at a representative mobile width (§22) |

Prefer Testing Library-style user-centric assertions. Do not snapshot entire pages as a substitute for behavior tests. Component and integration tests should exercise representative mobile and tablet viewports for shell, tables/list alternatives, and review flows when those surfaces change.

---

## 19. Performance

Optimize with evidence. Default to clear architecture first.

| Technique | Guidance |
| --- | --- |
| **Lazy routes** | Feature route modules load on demand |
| **Code splitting** | Split by feature/route, not by micro-components |
| **Memoization** | Use when profiling shows need; do not sprinkle by habit |
| **Virtualization** | For very large tables/lists when rendering cost is proven |
| **Prefetch** | On navigation intent for hot paths |
| **Bundle size** | Watch design-system and icon imports; prefer Lucide tree-shakeable usage |

Premature optimization that fractures feature ownership is a regression.

---

## 20. Evolution strategy

### Adding a new feature

1. Create `features/<name>/` with only needed folders
2. Add API functions + contracts alignment
3. Add queries/mutations with owned keys
4. Add routes into the app route tree under the correct workspace layout
5. Compose `ui` primitives; add to `ui/` only when reuse is real
6. Cover schemas and critical flows with tests
7. Review against ADR-021 and this blueprint’s merge rules

### Evolving modules

- Split a feature when it outgrows a single ownership story (e.g. Knowledge → Sources / Proposals / Memories already suggests separate features)
- Promote shared code only after proven reuse
- Deprecate by moving callers, not by leaving dual homes

### Evolving the design system

- Change `ui/` primitives centrally
- Features should rarely fork visual behavior
- Token and density changes land in design-system layers, not one-off feature CSS (see §21)

### Staying clean over years

- Protect dependency direction in review
- Reject dumping grounds early
- Keep server state in Query and shareable state in the URL
- Treat Quiet Confidence (ADR-021) as a review criterion equal to TypeScript correctness
- Keep features on semantic tokens so visual evolution does not require feature rewrites

---

## 21. Theme and token architecture

The entire visual system is **token-driven**.

Feature modules must express appearance through semantic tokens, not through scattered Tailwind palette classes or raw color literals. A future designer must be able to replace brand color, adjust neutrals, contrast, radii, shadows, and typography — and eventually introduce organization branding — **without rewriting feature components**.

This section defines architecture only. It does **not** define final color values, hex codes, or a concrete palette.

### Source of truth

Visual ownership stack:

```text
Global tokens
        → define the visual language

shadcn components
        → consume tokens

UI wrappers and variants
        → standardize behavior

Feature components
        → compose UI only, without knowing the concrete palette
```

Technical binding:

```text
CSS custom properties (tokens)
        ↓
Tailwind theme mapping (semantic utilities)
        ↓
shadcn / ui primitives and wrappers (consume semantic utilities)
        ↓
Feature components (semantic class names / approved variants only)
```

| Layer | Owns |
| --- | --- |
| **Global tokens** | Visual language: colors, surfaces, typography, radii, shadows, breakpoints, motion — including light/dark (and future org overrides) |
| **Tailwind** | Maps semantic token names to utilities consumed in markup |
| **shadcn components** | Base primitives bound to tokens |
| **UI wrappers / variants** | Product-standardized behavior and variants on top of primitives |
| **Features** | Composition only — assemble screens from `ui` + semantic tokens; never own palette, type scale, or breakpoint systems |

Palette-oriented scales (raw blues, zincs, emeralds) may exist **only** inside the token definition layer as private implementation details that map into semantic tokens. They must not leak into feature class names.

### Dark and light themes

- **Dark mode is the primary design target.** Default product chrome, density, and contrast decisions are made for dark first.
- **Light mode is fully supported** as a first-class theme with its own deliberate token values.
- Light mode must **not** be treated as automatic inversion of dark. Surfaces, borders, text, and semantic colors are authored per theme.
- Theme switching changes token values at the document (or scoped root) level. Components do not branch on theme with hardcoded alternate palettes.

### Semantic color tokens

Feature code uses semantic names such as:

| Token role | Intent |
| --- | --- |
| `background` | App/page root background |
| `surface` | Default panel / card / table surface |
| `surface-elevated` | Raised surface (overlays, popovers, elevated panels) |
| `foreground` | Primary text |
| `foreground-muted` | Secondary / meta text |
| `border` | Default borders and dividers |
| `primary` | Brand / primary action fill |
| `primary-foreground` | Text/icon on primary |
| `success` | Positive / succeeded semantic |
| `warning` | Caution / attention semantic |
| `destructive` | Danger / delete / failed semantic |
| `info` | Informational semantic |

Additional semantic tokens may be introduced when a new **role** appears (e.g. `ring`, `accent`, `muted`, `chart-1`…). New tokens require a named role, not a one-off color preference.

Feature code must **not** depend on palette-oriented names such as:

- `blue-500`
- `zinc-900`
- `emerald-600`
- `red-400`

### Architectural rules by concern

| Concern | Rule |
| --- | --- |
| **Brand color replacement** | Brand is expressed only through tokens such as `primary` / `primary-foreground` (and related brand accents). Replacing brand means reassigning those tokens — not hunting feature files. |
| **Surface hierarchy** | Use `background` → `surface` → `surface-elevated` (and any approved extensions). Do not invent ad-hoc opacity stacks of random neutrals in features. |
| **Text hierarchy** | Use `foreground` / `foreground-muted` (and approved extensions such as `foreground-subtle` if introduced globally). Do not hardcode gray steps per screen. |
| **Borders** | Use `border` (and approved variants like `border-muted` if introduced globally). |
| **Focus states** | Focus rings use a global focus/ring token. Features must not invent per-screen focus colors. |
| **Semantic states** | Success, warning, destructive, info — and their foreground counterparts — are global. Status badges and alerts map domain status → these roles in the feature, but colors come from tokens. |
| **Chart / data visualization colors** | Charts consume a dedicated semantic series (`chart-1`…`chart-n` or equivalent), defined globally per theme. Features assign series by index/role, never by raw palette. Visualization tokens must remain distinguishable in both themes and meet contrast expectations against chart surfaces. |

### Decision ownership

| Decision | Belongs in |
| --- | --- |
| Token names, theme values, radii, shadows, typography scales, motion durations | **Global tokens** (`app` styles / design-token layer) |
| Button/input/badge/alert visual variants bound to tokens | **Component variants** (`ui/`) |
| Which domain status maps to success/warning/destructive; layout density choices within approved patterns | **Feature-level presentation** (`features/`) |
| Organization branding overrides (future) | **Scoped token overrides** at org/workspace root — still semantic names underneath |

Features choose **which semantic role** to apply. They do not choose **which raw color** implements that role.

### Prohibitions in feature modules

Unless there is a **documented exceptional use case** (with rationale in the PR):

- No hardcoded `hex`, `rgb`, or `hsl` color literals in feature modules
- No arbitrary Tailwind palette classes (`bg-zinc-900`, `text-blue-500`, `border-emerald-600`, …)
- No one-off arbitrary color values in class strings for product chrome
- No copying shadcn default palette class names into features to “make it look right”

Exceptions are rare (e.g. rendering user-supplied brand assets, third-party embeds). They must be isolated and must not become a pattern.

Token definition files and approved `ui/` primitives are the only places that bind semantic roles to concrete values.

### Organization branding (future)

Architecture must allow org-level token overlays later:

- Override brand tokens (`primary`, accents) under an organization (or workspace) scope
- Optionally adjust limited surface/contrast tokens within guardrails
- Never require feature components to read “org color” props for routine chrome

Features remain theme-agnostic consumers of semantics. Branding is a token injection problem, not a component rewrite problem.

### Gradual token evolution without app-wide regressions

Tokens will change. Change must be controlled:

1. **Add before break** — introduce a new semantic token; migrate callers; remove the old token only after zero usage.
2. **Alias during transition** — keep deprecated token names as aliases to the new values for one migration window.
3. **Theme parity checklist** — every token change is verified in dark (primary) and light (supported) before merge.
4. **Contrast gate** — text/icon tokens must meet accessibility contrast on their intended surfaces in both themes.
5. **Visual review surfaces** — prefer a small set of reference screens (shell, table, form, proposal review, empty/error) for visual QA when tokens move.
6. **No drive-by palette edits in feature PRs** — token value changes land in dedicated design-system / token PRs, not buried inside feature work.
7. **Chart series stability** — do not reorder chart token meanings casually; treat series roles as a contract for saved dashboards later.

The goal is that Quiet Confidence (ADR-021) survives years of palette refinement because features never owned the palette.

---

## 22. Responsive and mobile-first architecture

BRAINZ must be **fully usable in a mobile web browser** before native Android or iOS apps exist.

Responsive behavior is a **product requirement**, not a later enhancement. The frontend is designed **mobile-first** and progressively enhanced for larger screens.

### Supported viewports (minimum)

| Class | Intent |
| --- | --- |
| **~320px mobile** | Narrowest supported width; essential workflows must complete |
| **Larger phones** | Comfortable one-handed use; primary actions reachable |
| **Tablets** | Hybrid layouts; optional persistent nav where space allows |
| **Laptops** | Full workspace shell with sidebar |
| **Desktop monitors** | Dense working surfaces without forcing unused whitespace |

Success is **not** visual similarity across devices. Success is that **every essential workflow can be completed comfortably from a mobile browser**.

### Core principles

- Design for the smallest supported width first; enhance for more space.
- Do not merely shrink the desktop UI.
- Primary actions remain visible and reachable on touch devices.
- Touch targets are appropriately sized for fingers.
- Interactions must not depend on hover.
- Critical functionality must not require a mouse or physical keyboard (on-screen keyboard for text entry is expected).
- Avoid fixed widths and brittle `100vh` layouts that break on mobile browser chrome.
- Account for mobile viewport behavior (dynamic toolbars) and **safe areas** where relevant (notches, home indicators).
- Accessibility and responsive behavior are verified **together**.

### Shell and navigation

| Surface | Responsive rule |
| --- | --- |
| **Application shell** | Mobile: compact top bar + content. Desktop: persistent sidebar + main. Shell never traps content under fixed chrome without scroll. |
| **Organization / Brain navigation** | Always discoverable. On small screens, switching org/brain lives in the mobile nav drawer (or equivalent accessible switcher), not only in a desktop sidebar. |
| **Sidebar** | Desktop: persistent workspace sidebar. Mobile: transforms into an **accessible navigation drawer** (open/close, focus trap, Escape, restored focus). Do not CSS-shrink the desktop sidebar into a unusable strip. |
| **Headers** | Collapse secondary chrome first. Title + primary action remain; meta and tertiary controls move into menus or progressive disclosure. |
| **Breadcrumbs** | Shorten or collapse to parent + current on small screens; full trail on larger screens when useful. Never consume the primary action row. |
| **Page actions** | Primary action stays reachable (header or sticky action region). Secondary actions collapse into an overflow menu. |

### Forms, dialogs, and feedback

| Surface | Responsive rule |
| --- | --- |
| **Forms** | **One column on mobile** unless fields are tightly related and remain readable side-by-side (e.g. short related pairs). Labels remain visible; do not rely on placeholder-only labeling. |
| **Dialogs** | Large desktop dialogs become **sheets or full-screen flows** on mobile when content or actions would otherwise be cramped. Preserve cancel/confirm affordances and focus management. |
| **Notifications** | Toasts/banners must not obscure primary actions or system safe areas; stack and dismiss accessibly on small screens. |

### Tables, filters, and bulk actions

Desktop data tables require an **explicitly designed mobile representation**. Do **not** automatically wrap every table in horizontal scrolling.

| Pattern | When to use |
| --- | --- |
| **Reduced-column table** | A few columns still communicate the row’s identity and status |
| **Responsive rows** | Key fields stack inside the row while preserving list semantics |
| **Card list** | Each entity is a scannable card with primary meta + actions |
| **Compact list–detail** | List first; detail/review on a subsequent screen or split view on tablet+ |
| **Controlled horizontal scroll** | Only when preserving tabular relationships is essential — and with clear affordance that more content exists |

| Surface | Responsive rule |
| --- | --- |
| **Filters** | Prefer a filter sheet/panel on mobile; show active filter chips/summary when collapsed. Clearing filters must be obvious. |
| **Bulk actions** | Selection mode on mobile (explicit enter/exit). Bulk action bar becomes sticky bottom or sheet actions; never assume multi-select via hover. |

Dense enterprise workflows must remain **understandable** on small screens even when they cannot preserve the exact desktop layout.

### Product workflows

| Workflow | Responsive rule |
| --- | --- |
| **Review (Knowledge Proposals)** | Requires a **mobile-specific interaction model**, not a scaled-down desktop diff. Prefer staged sections (summary → content → evidence → decision actions) with sticky approve/reject. Side-by-side diff is a large-screen enhancement. |
| **Source details** | Progressive disclosure: identity/status first; body content scrollable; metadata collapsed by default on small screens. |
| **Processing status** | Status and next action first; timeline/details expandable. Live updates must not jump the viewport destructively. |

### Progressive disclosure rules

Content may be **hidden, collapsed, reordered, or progressively disclosed** when:

1. It is secondary to the current decision or next action
2. It remains reachable within one or two intentional gestures
3. Its absence does not block an essential workflow
4. Disclosure state does not hide errors, permissions, or destructive consequences

Do **not** hide primary actions, blocking errors, or legal/destructive confirmations behind disclosure.

Reordering is allowed to prioritize status → content → meta on small screens, provided information architecture remains coherent with desktop.

### Layout prohibitions

- No fixed pixel page widths that force horizontal page scroll for normal workflows
- No layouts that assume hover-only tooltips for critical information (provide an alternative)
- No relying solely on `100vh` without accounting for mobile browser UI; prefer safe, flexible min-height patterns
- No touch targets that are only comfortable with a precision pointer

### Ownership

| Layer | Owns |
| --- | --- |
| **`app/` layouts / shell** | Breakpoints for shell, drawer vs sidebar, safe-area padding |
| **`ui/`** | Responsive primitives (sheet vs dialog behavior, stack layouts, action bar patterns) |
| **`features/`** | Per-workflow mobile representation (table→cards, proposal review model, filter sheets) |

Breakpoint tokens/utilities live in the global styling layer; features choose patterns, not one-off magic widths scattered without system alignment.

### Testing

Responsive behavior is part of the testing strategy (§18):

- Include **representative mobile and tablet viewport** tests for shell navigation, primary forms, tables/list representations, and proposal review
- Verify **keyboard/screen-reader and touch** paths together where components change (drawer, sheet, disclosure)
- E2E critical paths must be executable at a narrow mobile width, not only at desktop defaults

Visual QA compares **task completion**, not pixel parity with desktop.

---

## Architectural rules (PR checklist)

Every frontend pull request should satisfy these rules before merge:

1. **Feature ownership is clear** — new product UI lives under `features/<name>`, not a global components dump.
2. **Dependency direction holds** — no `ui` → feature/api, no `shared` → feature, no feature circular imports; features do not own global visual values.
3. **Server state uses Query** — no Context/store for API entities; keys are feature-owned and stable.
4. **Shareable view state uses the URL** — filters, sort, pagination, and Brain context are linkable where users expect.
5. **API access goes through the API layer** — no ad-hoc `fetch` in components; contracts stay aligned with `@brainz/contracts`.
6. **Auth follows ADR-020** — access token in memory, single-flight refresh, one retry, safe logout on refresh failure.
7. **`ui` stays domain-free** — design-system components have no business rules or network calls.
8. **Tables meet working-surface standards** — loading, empty, error, sort/filter/selection as applicable (ADR-021).
9. **Forms use RHF + Zod** — client validation and mapped server errors; no bespoke form islands without cause.
10. **Errors and empty states are actionable** — users get a next step; no jargon-first failure copy.
11. **No feature component introduces hardcoded product colors** — semantic tokens and approved variants only (§21).
12. **The screen works in both dark and light themes** — no theme-specific one-offs buried in feature code.
13. **The essential workflow is usable at 320px width** — mobile-first, not desktop-shrunk (§22).
14. **The interaction does not depend on hover** — critical affordances work with touch and keyboard.
15. **Desktop tables have an intentional mobile behavior** — reduced columns, cards, list–detail, or controlled scroll — never an accidental squeeze (§22).
16. **Primary actions remain reachable on touch devices** — appropriately sized targets; not buried in hover chrome.
17. **Tests match the risk** — pure logic and critical flows covered; include representative mobile/tablet viewports; E2E reserved for high-value journeys.
18. **Quiet Confidence is preserved** — no decorative motion, brand-dominated chrome, or AI-gimmick UI that contradicts ADR-021.

This blueprint is the frontend equivalent of backend architectural discipline. When uncertain, choose the option that preserves modularity, clear ownership, and long-term navigability.
