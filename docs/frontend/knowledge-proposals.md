# Knowledge Proposals

Human-in-the-loop review of AI-generated knowledge before it becomes trusted Brain memory.

```text
Source → processing → Knowledge Proposal → human review → approve/reject → Memory
```

Authoritative backend review: [frontend-read-model-review.md](../backend/frontend-read-model-review.md).  
Related: [sources.md](./sources.md), [workspace-dashboard.md](./workspace-dashboard.md), [application-shell.md](./application-shell.md), [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md).

---

## Product workflow

AI proposes. A human decides. The UI is an approval queue (PR / Linear–like), not a chatbot or playground. Unapproved content is labeled **Proposed knowledge**, never trusted Memory.

---

## Routes

| Route | Purpose |
| --- | --- |
| `/brains/:brainId/proposals` | Proposal queue + filters + cursor pagination |
| `/brains/:brainId/proposals/:proposalId` | Proposal review / decision record |

Protected by the Brain operational route gate. Archived Brains redirect to overview. Missing/inaccessible Brains use existing unavailable UI. Switching Brain from proposal detail navigates to the new Brain’s proposal queue (proposal ids are not portable).

Sidebar **Proposals** → `/brains/:brainId/proposals`.

Shell breadcrumbs for detail: `Org → Brain → Proposals → Review`.

---

## Backend endpoints

| Method | Path |
| --- | --- |
| `GET` | `/api/brains/:brainId/knowledge-proposals` |
| `GET` | `/api/brains/:brainId/knowledge-proposals/:proposalId` |
| `POST` | `/api/brains/:brainId/knowledge-proposals/:proposalId/approve` |
| `POST` | `/api/brains/:brainId/knowledge-proposals/:proposalId/reject` |

Typed clients: `apps/web/src/api/knowledge/proposals-api.ts`.

Approve body: `{ expectedUpdatedAt: string }` (optional title/content overrides exist in the contract but are **not** used in MVP — no proposal editing).

Reject body: `{ expectedUpdatedAt: string; reason: string }` (trimmed, required, max 1000 characters).

Approve response includes `{ proposal, memory }` (`MemorySummary`). After success the UI offers **Open trusted Memory** to `/brains/:brainId/memory/:memoryId`. The summary is not seeded into Memory detail cache (missing nested provenance). Proposal detail does **not** retain a Memory id after reload — see [memory.md](./memory.md).

---

## Query keys

```ts
proposalsQueryKeys.list(brainId, filters)
proposalsQueryKeys.pending(brainId, limit) // → list with PENDING_REVIEW + limit
proposalsQueryKeys.detail(brainId, proposalId)
```

Dashboard pending attention reuses `proposalsQueryKeys.pending` / `pendingProposalsQueryOptions`. Do not invent a second Proposal key hierarchy.

Omitted list `status` normalizes to `PENDING_REVIEW` in keys so they stay aligned with the backend default.

---

## Filters

URL search (validated):

| Param | Notes |
| --- | --- |
| `status` | `PENDING_REVIEW` \| `APPROVED` \| `REJECTED` |
| `type` | `FACT` \| `DECISION` \| `PROCEDURE` |
| `sourceId` | UUID; URL-owned (e.g. from Source detail) |
| `processingRunId` | UUID; URL-owned |

**Default queue decision:** the URL **omits** `status` for the default pending view. The client still sends `status=PENDING_REVIEW` to the API so keys and dashboard pending queries stay consistent. Invalid enum / non-UUID values are dropped.

Visible filters: status + type. `sourceId` / `processingRunId` are contextual (shown as chips when present). No client-side content search.

---

## Cursor pagination

Infinite query with backend `nextCursor`. Load more only. No page numbers or invented totals. Repeated-cursor guard. Filter changes reset pages via query keys. Next-page failure keeps loaded rows and offers Retry Load More.

---

## Queue default

Opening `/proposals` without search shows pending review work. Empty pending queue is a calm positive state (“No proposals currently require review”), not an error.

---

## List / detail contract split

**List rows:** title, content preview, type, status, Source summary, ProcessingRun summary (attempt/provider/model), createdAt, reviewedAt.

**Detail:** full content, `updatedAt` (required for concurrency), Source + ProcessingRun provenance, review block (`reviewedById`, `reviewedAt`, `rejectionReason`).

Reviewer display is limited to raw `reviewedById` when present — no invented display names.

---

## Permission-aware review

Presentation helper: `canReviewKnowledgeProposal(accessRole)` (Editor, Admin, Organization Owner). Viewer sees read-only detail. Backend remains authoritative. Terminal proposals never show approve/reject controls.

---

## Approve flow

Confirmation dialog → `POST .../approve` with `expectedUpdatedAt: proposal.updatedAt` from the loaded detail. Pending state disables conflicting reject. On success: invalidate detail, Brain proposal lists (incl. dashboard pending), Source detail + Source lists, and Brain Memory lists. Stay on the detail page; show approved state with **Open trusted Memory** when the response includes `memory.id`.

---

## Reject flow

Accessible dialog with required reason (RHF + Zod). Whitespace-only rejected; max 1000. On failure keep dialog open and preserve input (except concurrency conflicts — dialog closes after refresh). Same invalidation as approve (without Memory).

---

## `expectedUpdatedAt` and concurrency

Optimistic concurrency is mandatory. The frontend always sends the `updatedAt` from the Proposal detail currently displayed.

### Conflict handling

Domain code `KNOWLEDGE_PROPOSAL_REVIEW_CONFLICT` exists, but Nest maps it to a plain `ConflictException(message)` — **HTTP 409 without a structured `code` field**. The UI treats ApiError `CONFLICT` (409) during review as a concurrency/stale-state conflict:

1. Do not claim success
2. Do not auto-resubmit with a new timestamp
3. Close confirmation/reject dialogs that would act on stale state
4. Invalidate detail + lists + Source detail
5. Show: “This proposal changed while you were reviewing it. The latest version has been loaded.”
6. Present the newly loaded status (often terminal)

Message text is used only as a secondary heuristic for archived Brain vs already-reviewed wording.

Mutations never retry (`QueryClient` global `mutations.retry: false`).

---

## Mutation invalidation

After approve/reject:

- `proposalsQueryKeys.detail(brainId, proposalId)`
- `[...proposalsQueryKeys.lists(), brainId]` (covers dashboard pending)
- `sourcesQueryKeys.detail(brainId, sourceId)`
- `[...sourcesQueryKeys.lists(), brainId]`
- after **approve** only: `[...memoriesQueryKeys.lists(), brainId]`

Do not clear the entire cache.

---

## Source integration

Source detail proposal counts include a link:

`/brains/:brainId/proposals?sourceId=:sourceId`

Proposal detail links to `/brains/:brainId/sources/:sourceId`.

When the detail contract includes `processingRun.id`, **View processing run** links to `/brains/:brainId/processing/:processingRunId`. See [processing.md](./processing.md).

---

## Dashboard integration

Attention pending proposals use the shared list key factory. After review, focus/refetch removes reviewed items from the pending queue. Attention rows for proposals navigate to proposal detail.

---

## Loading / empty / error

| State | Behavior |
| --- | --- |
| Queue loading | List-shaped skeleton; shell stays mounted |
| Empty pending | Calm message + optional Sources link |
| Empty filtered | No matches + reset filters |
| Initial error | Message + Retry |
| Next-page error | Keep rows + Retry Load More |
| Detail loading | Status text |
| Detail not found | Unavailable + back to queue |
| Detail error | Safe message + Retry |

No queue polling. Detail relies on focus refetch + mutation-time concurrency.

---

## Accessibility

- Table + mobile cards with text status
- Explicit Approve / Reject labels (not icon-only)
- Dialogs trap focus; reject reason labeled and validated
- `<time dateTime>` for timestamps
- Alerts for mutation errors without excessive noise
- Copy action feedback on proposed content

---

## Current backend limitations

1. **No structured concurrency code in HTTP body** — use HTTP 409 / ApiError `CONFLICT`.
2. **Reviewer is an id only** — no display name endpoint.
3. **List always filters by a status** (default pending) — no “all statuses” query.
4. **Approve contract allows title/content overrides** — unused on purpose (no editing MVP).
5. **No Memory id on Proposal detail after reload** — session-only link from approve response; see [memory.md](./memory.md).

---

## Intentionally deferred

Proposal editing, diffs, comments, assignment, bulk review, AI regeneration, WebSockets / live collaborative review, keyboard shortcut systems, generic approval-engine abstractions.

Memory browsing is documented in [memory.md](./memory.md).
