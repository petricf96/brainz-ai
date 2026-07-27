# Frontend Read-Model Review

**Date:** 2026-07-23  
**Scope:** Backend HTTP query APIs evaluated for frontend consumers (contracts, efficiency, screen composition, pagination, authz).  
**Not in scope:** Refactors, migrations, new endpoint implementation, ADRs.

**Evidence sources:** Nest controllers under `apps/api/src/**/presentation`, use-cases, Prisma schema/queries, `@brainz/contracts`, controller tests where present.

**Documentation note:** Only [ADR-020](../decisions/ADR-020-authentication-and-session-management.md) and [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md) exist in-repo. Domain ADRs for Sources/Processing/Proposals/Memory/Audit were **not found**; this review treats **controllers, contracts, use-cases, and schema as the real contract**.

---

## 1. Executive summary

BRAINZ already has a **strong brain-scoped knowledge read stack** for Sources, ProcessingRuns (per source), Knowledge Proposals, and Memories: cursor pagination, stable sort, list/detail separation, and list rows that embed enough processing/proposal summary to avoid classic N+1 for those screens.

The platform is **not yet ready for a truthful Application Shell or Workspace Dashboard**, because there are **no organization or Brain list/detail read APIs**, and **`GET /api/auth/me` returns only the user**. Without those, the frontend cannot establish trusted workspace context after login.

**Before Sources UI:** add minimal org + Brain read models (or an equivalent bootstrap), keep Source list as-is (it is largely ready), and make retry eligibility / structured errors slightly clearer.  
**Do not** invent GraphQL, a mega dashboard stats endpoint, or a dual mobile API.

| Verdict | |
| --- | --- |
| Knowledge list/detail (brain-scoped) | Generally production-shaped |
| Workspace bootstrap (org/brain/me) | Missing — blocks shell truthfulness |
| Brain-wide processing / activity | Missing — blocks Processing page & activity UI |
| Aggregates / totals | Absent by design today — acceptable short-term |

---

## 2. Current API inventory

**Global prefix:** `/api` (`apps/api/src/main.ts`).  
**Auth:** `AuthenticationGuard` as `APP_GUARD`; `@Public()` only where noted.

**Total HTTP endpoints reviewed: 19** (7 controllers). Audit has **no** HTTP surface.

> **Update (2026-07-23):** Workspace-context reads implemented — see [workspace-context-read-models.md](./workspace-context-read-models.md) (`GET /organizations`, `GET /organizations/:organizationId/brains`, `GET /brains/:brainId`). Endpoint count above is the pre-implementation inventory.

### Auth — `auth.controller.ts`

| Method | Route | Auth | Scope | Request | Response | Pagination | Style | Frontend use |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | — | `RegisterRequest` | `RegisterResponse` (+ cookie) | — | Command | Sign-up |
| POST | `/api/auth/login` | Public | — | `LoginRequest` | `LoginResponse` (+ cookie) | — | Command | Sign-in |
| POST | `/api/auth/refresh` | Public | Cookie | — | `RefreshResponse` | — | Command | Session restore |
| POST | `/api/auth/logout` | Public | Cookie | — | 204 | — | Command | Sign-out |
| GET | `/api/auth/me` | Bearer | User | — | `{ user }` only | — | Query | Current user display |

### Organizations — `identity-organization.controller.ts`

| Method | Route | Auth | Request | Response | Style | Frontend use |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/organizations` | Bearer | `{ name }` | `CreateOrganizationResponse` | Command | Create org |

**No list / get / members / switch.**

### Brains — `brain-management.controller.ts`

| Method | Route | Auth | Request | Response | Style | Authz |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/brains` | Bearer | `{ organizationId, name }` | `CreateBrainResponse` | Command | Org `OWNER` \| `ADMIN` |

**No list / get / archive.**

### Sources (+ nested processing) — `sources.controller.ts`

| Method | Route | Authz | Query / body | Response | Pagination |
| --- | --- | --- | --- | --- | --- |
| POST | `/api/brains/:brainId/sources` | Editor | `{ title?, content }` | Submit response | — |
| GET | `/api/brains/:brainId/sources` | Viewer | status, type, submittedById, processingStatus, cursor, limit | `ListSourcesResponse` | Cursor, default 20, max 100 |
| GET | `/api/brains/:brainId/sources/:sourceId` | Viewer | — | `SourceDetail` | — |
| GET | `.../sources/:sourceId/processing-runs` | Viewer | status, trigger, cursor, limit | `ListSourceProcessingRunsResponse` | Cursor |
| POST | `.../processing-runs/:processingRunId/retry` | Editor | — | Retry response | — |

### Knowledge proposals — `knowledge-proposals.controller.ts`

| Method | Route | Authz | Notes |
| --- | --- | --- | --- |
| GET | `/api/brains/:brainId/knowledge-proposals` | Viewer | Default `status=PENDING_REVIEW` |
| GET | `.../:proposalId` | Viewer | Full content + review block |
| POST | `.../:proposalId/approve` | Editor | Requires `expectedUpdatedAt` |
| POST | `.../:proposalId/reject` | Editor | Requires `expectedUpdatedAt` + reason |

### Memories — `memories.controller.ts`

| Method | Route | Authz | Notes |
| --- | --- | --- | --- |
| GET | `/api/brains/:brainId/memories` | Viewer | Default `status=ACTIVE` |
| GET | `.../:memoryId` | Viewer | Full content + provenance nests |

### Health — `health.controller.ts`

| Method | Route | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Ops probe — **not a frontend product API** |

### Audit

Write-only (`AuditWriter`). **No read controller.** Indexed for org/brain/time queries in Prisma, unused by HTTP.

### Users / Memberships (HTTP)

No dedicated user-profile or membership list/controllers beyond auth + org create side effects.

---

## 3. Frontend screen readiness matrix

| Screen | Required data | Current endpoint(s) | Initial requests | Follow-ups / N+1 | Missing / correction | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Post-login routing | User + orgs + brains + defaults | `/auth/me` only | 1 | Many invented clientside | Org/Brain reads or bootstrap | **Blocked** |
| Workspace Dashboard | Org context, Brain focus, pending proposals, failed/active processing, activity | Proposals + Sources filters only | 4–5 **if** brainId known | Polling OK | Org/Brain list; activity; optional summaries | **Blocked** (context); knowledge sections **Ready with composition** once brainId trusted |
| Application Shell nav | Org name, Brain list, role labels | None | — | Fixtures today | Org + Brain list | **Blocked** |
| Brain Overview | Brain metadata, optional operational summary | None for Brain; knowledge lists if brainId known | — | — | `GET` Brain detail (+ optional summary) | **Blocked** |
| Source List | Rows + latest processing + filters + cursor | `GET .../sources` | 1 | **None required for latest run** | Minor: retry flag, avoid loading full `content` in SQL | **Ready with minor composition** |
| Source Detail | Metadata, content, latest run, proposal counts, history entry | `GET .../sources/:id` + optional runs list | 1–2 | Runs list separate | Explicit `retryEligible`; content size policy | **Ready with minor composition** |
| Processing List (Brain) | Active/recent/failed runs + Source summary | Sources `processingStatus` workaround only | N filters | Not a true run feed | Brain-scoped ProcessingRun list | **Blocked** for dedicated Processing UI |
| Processing Detail / history | Run list per Source | `GET .../processing-runs` | 1 | No get-by-id run | Optional run detail later | **Ready** for Source-scoped history |
| Proposal Queue | Pending list | `GET .../knowledge-proposals` | 1 | — | Optional pending count | **Ready** |
| Proposal Review | Detail + concurrency token | `GET .../:id` + approve/reject | 1 | Source detail only if deeper evidence needed | Reviewer display names (ids only today) | **Ready with minor composition** |
| Memory List/Search | Browse/filter | `GET .../memories` | 1 | No search | Search deferred | **Ready** for browse MVP |
| Memory Detail | Full + provenance | `GET .../:id` | 1 | — | — | **Ready** |
| Settings | Org/Brain/members | Create-only | — | — | Entire settings read surface | **Intentionally deferred** |
| Activity / History | Readable events | Audit write-only | — | — | Activity read or projection | **Intentionally deferred** / **Blocked** if UI required |

---

## 4. Authentication and actor context

### What exists

- ADR-020 session model is sound for SPA: memory access JWT, HttpOnly refresh cookie, rotation, reuse revocation.
- Login/register/refresh return `user: { id, email, displayName, createdAt }`.
- `GET /api/auth/me` → same user only (`get-current-user.use-case.ts`). **No memberships, orgs, brains, roles, or defaults.**

### Frontend questions that cannot be answered

| Question | Answerable today? |
| --- | --- |
| Which organizations can this user access? | No |
| Which organization opens by default? | No |
| What role does the user hold? | No |
| Which Brains can they open? | No |
| Can they administer the org? | No |
| Has access changed since session began? | Only indirectly (403 on resource calls) |

### Approaches

| Approach | Description | Pros | Cons |
| --- | --- | --- | --- |
| **A** | Minimal `/auth/me` + separate org/Brain queries | Clear ownership; cacheable lists; matches DDD modules | Extra round-trips after login |
| **B** | Bootstrap endpoint: user + initial workspace | One shot for shell; tailored for SPA | New surface; risk of becoming a god DTO |
| **C** | Bloated `/auth/me` with memberships + brains | Convenient | Couples session identity to tenancy graphs; harder cache invalidation; fights ADR-020’s narrow auth focus |

### Recommendation: **Approach A**, with optional thin **B** later

Keep `/auth/me` minimal (identity). Add:

1. `GET /api/organizations` (memberships for current user)  
2. `GET /api/organizations/:organizationId/brains` (or `GET /api/brains?organizationId=`)

If post-login latency becomes painful, add a **narrow** `GET /api/workspace/bootstrap` that composes those two reads without replacing them — not Approach C.

---

## 5. Module-by-module findings

### 5.1 Organizations / memberships

- **Create-only** HTTP. Membership rows exist in Prisma (`OrganizationMembership`) with roles `OWNER|ADMIN|EDITOR|VIEWER`.
- Frontend shell currently cannot truthfully show org switcher or empty-org state from API.
- **Needed (P0/P1):** list orgs for actor; include `id`, `name`, `status`, `role`, `createdAt`; stable order (e.g. `name ASC, id ASC`). Detail/members can wait for Settings.

### 5.2 Brains

- **Create-only** HTTP. Indexes on `organizationId` exist.
- Route `/brains/:brainId/*` is authorized via `BrainAccessPolicy` (brain membership or org OWNER). Unknown brain → **404**; known brain without access → **403** (existence leak for probing UUIDs — see §15).
- **Needed (P0):** list brains for an org the user can access; fields for nav: `id`, `organizationId`, `name`, `status`, optional `role`, `updatedAt`/`createdAt`.  
- **Detail (P1):** description/status/archivedAt for Overview — not every list field.
- Archived brains already blocked on knowledge access (`BrainArchivedError` → 409).

### 5.3 Sources (highest priority for next UI)

**List is well designed for the Source table:**

- Embeds **latest processing run** + `proposalCount` via `LEFT JOIN LATERAL` (`source-query.repository.ts`) — **no per-row ProcessingRun HTTP calls**.
- Filters: `status`, `type`, `submittedById`, `processingStatus` including `NOT_PROCESSED`.
- Cursor pagination with `createdAt DESC, id DESC`.
- Wire response uses `contentPreview` (300 code points).

**Gaps / corrections before Sources UI:**

| Issue | Severity | Notes |
| --- | --- | --- |
| SQL still `SELECT`s full `s.content` then maps to preview | P2 | Wastes I/O/memory at scale; select preview/truncation in SQL or store preview column |
| `retryEligible` not explicit | P1 | Frontend must infer from latest `FAILED` + “is latest” rules; retry use-case enforces latest/retryable |
| No `updatedAt` on Source list/detail contracts | P3 | Only `createdAt`; fine if sources are immutable content |
| Full `content` on detail always | P1 (policy) | Acceptable for PLAIN_TEXT MVP; document max size; later split “content” fetch if payloads grow |
| Creator is id-only (`submittedById`) | P2 | Join user display name when member directory exists |
| `processingStatus` filter on lateral join | P2 | Works; watch cost as Sources grow — indexes on `ProcessingRun(brainId, status)` help brain-wide feeds more than this filter |

**Source detail** already returns latest run summary + proposal status counts + `totalRuns` — strong for a detail header without N+1.

### 5.4 ProcessingRuns

- **Per-source list only.** Prisma has `@@index([brainId, status])` and `@@index([status, createdAt])` — ready for a brain-wide feed that **does not exist**.
- Dashboard workaround (filter Sources by `processingStatus`) is **acceptable short-term**, **not** a Processing page substitute (misses historical runs, multi-run Sources, run-centric sorting).
- Errors expose `{ code }` only — good for safety; no stack/message leak.
- Retry is command-only; conflicts → 409 with domain messages (structured codes in domain classes; HTTP body often plain message — see §14).

**Recommendation:**

| View | Model |
| --- | --- |
| Source list / detail | Source-centric + denormalized latest run (**keep**) |
| Processing feature / active work | Processing-centric Brain feed + Source `{ id, title }` summary (**add P1**) |

### 5.5 Knowledge Proposals

- Default list = review queue (`PENDING_REVIEW`) — matches product.
- List embeds source + processingRun summaries — **review queue without N+1**.
- Detail includes full content, `updatedAt`, review block — enough for PR-style review.
- **Optimistic concurrency:** approve/reject require `expectedUpdatedAt` — **correct and frontend-usable**.
- Reviewer is `reviewedById` only — display name needs a user summary later (P2).
- **No pending count** — UI can show “page length + nextCursor” or add a tiny summary later (P2, not P0).

### 5.6 Memory

- Append-from-approval model (approve creates memory); list is browse with filters, **no full-text search**.
- Provenance as FK ids on list; nested source/proposal on detail — good list/detail split.
- Lifecycle `ACTIVE|ARCHIVED` clear; versioning not exposed — treat as current snapshot until ADR says otherwise.
- Search/ranking **intentionally deferred**.

### 5.7 Audit / activity

- Writes rich actions (auth, source, processing, proposal, memory) via `AuditWriter`.
- Prisma indexes support org/brain timelines.
- **No read API.** Do **not** expose raw audit as product UI without a mapper (actor labels, safe metadata).
- Prefer a dedicated **activity projection** later (P2) rather than dumping `AuditRecord` to the SPA.

---

## 6. N+1 risks

| Pattern | Risk | Status |
| --- | --- | --- |
| Source list → per-row get processing runs | Classic N+1 | **Mitigated** (lateral latest run) |
| Proposal list → per-row get source | N+1 | **Mitigated** (nested select) |
| Memory list → per-row provenance fetch | N+1 | **Avoided** (scalar FKs on list) |
| Dashboard: Sources×3 filters + proposals | Fixed fan-out (4–5), not N+1 | Acceptable; polling on active only |
| Shell: unknown Brain count × detail | Would be N+1 | **N/A** — no list yet; design list to be nav-complete |
| Brain-wide processing via Source pages | Pseudo-N+1 / wrong model | **Open** until Processing feed exists |
| `BrainAccessPolicy` per request (2–3 queries) | Constant overhead | Fine; do not call inside loops |

**Highest-risk open pattern:** implementing Processing UI or dashboard “active runs” by iterating Sources client-side.

---

## 7. Pagination review

Shared cursor: `v1.` + base64url `{ createdAt, id }` (`created-at-id-cursor.ts`). Invalid cursor → **400**.

| Endpoint | Type | Default | Max | Sort | Tie-break | Total count | Empty / next |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sources list | Cursor | 20 | 100 | createdAt DESC | id DESC | No | `nextCursor` |
| Processing runs (per source) | Cursor | 20 | 100 | same | same | No | same |
| Proposals list | Cursor | 20 | 100 | same | same | No | same |
| Memories list | Cursor | 20 | 100 | same | same | No | same |

**Assessment:** Cursor pagination is the **right** choice for Sources/Proposals/Memories/Runs under concurrent inserts. Offset is **not** needed for MVP.

**Concerns:**

- No `totalCount` — tables cannot show “Page 3 of N”; use infinite scroll / “Load more”. Acceptable for MVP.
- Filters are applied server-side before cursor page — correct; ensure frontend includes the same filters when passing `cursor` (document for SPA).
- Active Processing feeds (when added) should use the same cursor recipe with `createdAt,id` or `startedAt,id` — keep stable.

---

## 8. Filtering and sorting review

| Resource | Filters today | Defaults | Sort exposed? |
| --- | --- | --- | --- |
| Sources | status, type, submittedById, processingStatus | status=`ACTIVE` | Fixed createdAt desc |
| Proposals | status, type, sourceId, processingRunId | status=`PENDING_REVIEW` | Fixed |
| Memories | status, type, sourceId, knowledgeProposalId, createdById | status=`ACTIVE` | Fixed |
| Runs | status, trigger | none | Fixed |

**Strengths:** Enums match contracts; defaults match primary UX (active sources, pending proposals).

**Gaps (not all required for MVP):**

- No `q` / title search on Sources (useful later — P3).
- No date-range filters (P3).
- No client-selectable sort (P3) — fixed sort is fine until product asks.
- `type` filters lack dedicated indexes — low volume OK.

**Required before Sources MVP:** current Source filters are **sufficient**.

---

## 9. Error-contract review

| Area | Behavior |
| --- | --- |
| Auth | Often `{ code, message }` (e.g. `INVALID_CREDENTIALS`, `REFRESH_TOKEN_REUSED`) |
| Knowledge controllers | Mix of `BadRequestException(message)`, `NotFoundException(message)`, `ForbiddenException(message)`, `ConflictException(message)` — **frequently string-only bodies** |
| Domain classes | Have `code` fields (e.g. `PROCESSING_RUN_NOT_RETRYABLE`) but HTTP mapping often drops structured `code` |

**Frontend impact:** SPA must sometimes parse Nest message shapes inconsistently (auth vs knowledge). Prefer a single public envelope: `{ code, message, fieldErrors? }` for all domain failures (P1).

Distinguishable today (with care):

| Concern | HTTP | Reliability |
| --- | --- | --- |
| Unauthenticated | 401 | Good (guard + auth) |
| Forbidden | 403 | Good (`BrainAccessDeniedError`) |
| Not found | 404 | Good |
| Validation / bad cursor | 400 | Message-oriented |
| Conflict (archived, retry, review race) | 409 | Good status; codes inconsistent on wire |
| Server | 500 | Empty-ish |

**Assumption:** No global exception filter standardizing codes — confirmed by per-controller `mapError`.

---

## 10. Authorization and isolation review

**Strengths:**

- Actor from JWT/session only (ADR-020) — no client `actorUserId`.
- Knowledge routes scope by `brainId` path + `BrainAccessPolicy` + resource `brainId` match (`findFirst` with both ids).
- Nested ids validated within parent (source under brain; run under source).

**Concerns:**

| Issue | Detail | Priority |
| --- | --- | --- |
| Brain existence vs access | Missing brain → **404**; no membership → **403** | P1 — prefer uniform **404** for “not accessible” to reduce UUID probing, **or** document intentional distinction |
| Org OWNER bypass | Org OWNER can access all brains without brain membership | By design — document for frontend permission UI |
| List isolation | All lists filter `brainId` after access check | Sound |
| Counts | No count endpoints — no cross-tenant count leak | N/A |

Frontend must **never** treat route params as authorization.

---

## 11. Query-efficiency concerns

| Endpoint / path | Issue | Scale | Remedy | Priority |
| --- | --- | --- | --- | --- |
| Sources list SQL | Selects full `content` for preview-only DTO | Large text × page size | Select truncated content / preview column | P2 |
| Proposals/Memories list | Prisma selects `content` then previews | Same | `select` without full content or DB-side left() | P2 |
| Source detail | Always returns full content | Large PLAIN_TEXT | Document limits; optional separate content resource later | P1 policy / P3 API |
| `processingStatus` filter | Filter after lateral latest-run | Large brains | Monitor; consider denormalized `latestProcessingStatus` on Source if hot | P2 |
| BrainAccessPolicy | 2–3 queries / request | High RPS | Cache membership briefly later | P3 |
| Missing brain-wide run list | Forces inefficient client patterns | Dashboard/Processing | Add indexed feed using existing `brainId,status` index | P1 |

Unbounded includes were **not** observed on list endpoints.

---

## 12. Missing read models

| Missing | Needed for | Priority |
| --- | --- | --- |
| List organizations (for actor) | Shell, dashboard, routing | **P0** |
| List brains (for org / actor) | Shell, routing, Sources entry | **P0** |
| Get brain detail | Overview, title breadcrumbs | **P1** |
| Get organization detail | Settings, header | **P1** (can lag Sources) |
| Workspace role on list rows | Nav affordances | **P1** |
| Brain-scoped ProcessingRun feed | Processing UI, honest “in progress” | **P1** |
| Activity / audit read | Dashboard activity | **P2** |
| Pending proposal count / Brain operational summary | Badges without fetching a page | **P2** |
| User summary batch (id → displayName) | Reviewer/submitter labels | **P2** |
| Memory search | Memory product depth | **P3** |
| Membership admin lists | Settings | **P3** / deferred |

---

## 13. Aggregate recommendations

Do **not** build a kitchen-sink `/dashboard/stats`.

| Summary | Justified? | When |
| --- | --- | --- |
| `GET .../brains/:id/knowledge-proposals/summary` → `{ pendingReview }` | Yes, if badges appear in shell/overview without loading queue | P2 |
| `GET .../brains/:id/processing/summary` → `{ pending, running, failedRecent }` | Yes with Processing UI / dashboard | P1–P2 (or derive from feed page) |
| Source totals | Low value if list is primary | Defer |
| Memory totals | Vanity unless product asks | Defer |

Exact counts need not be real-time; stale ≤30s is fine for badges.

---

## 14. Contract consistency findings

| Convention | Observation |
| --- | --- |
| List envelope | Consistent `{ items, nextCursor }` across knowledge lists |
| IDs | UUIDs |
| Timestamps | ISO strings on contracts |
| Enums | SCREAMING_SNAKE |
| User references | Raw ids (`submittedById`, `reviewedById`) — no shared `UserSummary` |
| Org/Brain summaries | Absent on knowledge lists (ids only where present) |
| Error envelope | **Inconsistent** (auth codes vs knowledge string exceptions) |
| `updatedAt` | On proposals; not on Source list item |
| Health | Separate product-irrelevant contract — OK |

Shared **conventions** (envelope, cursor, enums) are good. Do not force a single base DTO type.

---

## 15. Prioritized recommendations

### P0 — Blocks next feature or correctness/security for shell

1. **Organization list for current user** (id, name, status, membership role, ordering).  
2. **Brain list for accessible org** (id, organizationId, name, status, role, timestamps) — enough for sidebar + route allowlist.  
3. **Document/decide brain 403 vs 404** for inaccessible IDs (prefer not-found for both unknown and inaccessible if anti-enumeration matters).

### P1 — MVP quality (Sources now; Processing/Review soon)

1. Keep Source list/detail; add **`retryEligible`** (or document exact inference rules + contract test).  
2. **Structured error `code`** on knowledge HTTP errors (align with auth).  
3. **Brain detail** for Overview/breadcrumbs.  
4. **Brain-scoped ProcessingRun list** before Processing feature (Source filter workaround OK only for dashboard interim).  
5. Content size / PLAIN_TEXT limits documented for Source detail.  
6. Stop selecting full `content` in list SQL/Prisma selects when only preview is returned (can ship alongside Sources).

### P2 — Before scale / polish

1. Activity read model (mapped, not raw audit).  
2. Lightweight pending-proposal / processing summaries if badges needed.  
3. User display summaries for submitter/reviewer.  
4. Denormalized latest processing status on Source if lateral filters hurt.  
5. Optional workspace bootstrap composing org+brain lists.

### P3 — Later

1. Memory search, date filters, selectable sort.  
2. Separate content resource for large sources.  
3. Membership admin APIs, ETag/HTTP caching.  
4. Org switching UX beyond list+local preference.

---

## 16. Recommended implementation sequence

1. **Before Sources UI**  
   - P0 org list + Brain list (trusted `brainId` for all `/brains/:id/sources` calls).  
   - Confirm Source list contract with frontend (filters, cursor, embedded processing).  
   - Optional: `retryEligible` + list query without full content column.

2. **Alongside Sources UI**  
   - Source detail as-is; wire retry to existing command; surface 409 codes.  
   - Structured error envelope cleanup (can be incremental).

3. **Before Processing UI**  
   - Brain-scoped ProcessingRun feed + Source summary.  
   - Stop relying on Source `processingStatus` as the primary Processing page.

4. **Before Proposal Review UI**  
   - Already mostly ready; add reviewer display names when cheap; keep `expectedUpdatedAt`.

5. **Before Memory UI**  
   - Browse/detail ready; search later.

6. **After MVP**  
   - Activity projection, summaries, search, settings membership APIs, bootstrap endpoint if needed.

---

## 17. Explicitly do **not** build yet

- GraphQL gateway  
- Dual mobile-specific APIs  
- Generic `/dashboard/stats` grab-bag  
- Raw AuditRecord dump to SPA  
- Offset pagination for knowledge lists  
- Vector/search internals in public DTOs  
- Expanding `/auth/me` into a tenancy dump (Approach C)  
- Per-Source processing fetch from the SPA for list screens  
- Organization member admin UI APIs before Settings  
- Real-time websockets for processing (polling on a lean feed is enough)

---

## 18. Caching and concurrency (brief)

| Concern | Status |
| --- | --- |
| Proposal review races | **Handled** via `expectedUpdatedAt` → 409 conflict |
| Retry latest-run guards | **Handled** in retry use-case (not-latest / not-retryable → 409) |
| ETag / Last-Modified | Not present — not required for MVP |
| List cache | Frontend TanStack Query staleTime sufficient once Brain id trusted |

---

## 19. Mobile / bandwidth

- List previews (300 code points) are mobile-friendly **on the wire**.  
- Avoid downloading Source detail content for list rows (already avoided).  
- Processing polling should use a **lean run feed**, not repeated full Source pages.  
- Default page size 20 is appropriate; do not raise defaults for “desktop density”.

---

## 20. Assumptions and uncertainties

- No OpenAPI catalog was treated as authoritative; contracts + controllers were.  
- Domain ADRs beyond 020/021 were **missing** from `docs/decisions` — product rules inferred from code.  
- Whether 403-vs-404 for brains is intentional security theater vs accident is **uncertain**; flagged for explicit decision.  
- PLAIN_TEXT max content length enforcement details were not exhaustively re-audited beyond submit validation paths — Source detail payload risk remains a policy item.
