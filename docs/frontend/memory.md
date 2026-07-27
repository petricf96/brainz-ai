# Memory

Trusted Brain knowledge that has passed human review.

```text
Source → Processing → Knowledge Proposal → Human Review → Trusted Memory
```

Authoritative backend review: [frontend-read-model-review.md](../backend/frontend-read-model-review.md).  
Related: [knowledge-proposals.md](./knowledge-proposals.md), [sources.md](./sources.md), [application-shell.md](./application-shell.md), [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md).

---

## Product meaning

Memory is **trusted organizational knowledge** for a Brain. It is not pending AI output. Provenance to Source and Knowledge Proposal remains visible. Lifecycle is currently `ACTIVE | ARCHIVED` (archived is historical, not deleted).

This MVP is **browse and detail only** — no create/edit/archive/delete/search commands.

---

## Routes

| Route | Purpose |
| --- | --- |
| `/brains/:brainId/memory` | Memory list + filters + cursor pagination |
| `/brains/:brainId/memory/:memoryId` | Memory detail |

Uses the established singular `memory` path (sidebar already points here). Protected by the Brain operational route gate. Switching Brain from Memory detail drops to the new Brain’s Memory list.

Shell breadcrumbs for detail: `Org → Brain → Memory → Detail`.

---

## Backend endpoints

| Method | Path |
| --- | --- |
| `GET` | `/api/brains/:brainId/memories` |
| `GET` | `/api/brains/:brainId/memories/:memoryId` |

Typed clients: `apps/web/src/api/knowledge/memories-api.ts`.

---

## Query keys

```ts
memoriesQueryKeys.list(brainId, filters)
memoriesQueryKeys.detail(brainId, memoryId)
```

Omitted list `status` normalizes to `ACTIVE` (backend default). Approval mutations invalidate `[...memoriesQueryKeys.lists(), brainId]`.

---

## Filters

URL search (validated):

| Param | Notes |
| --- | --- |
| `status` | `ACTIVE` \| `ARCHIVED` |
| `type` | `FACT` \| `DECISION` \| `PROCEDURE` |
| `sourceId` | UUID; URL-owned |
| `knowledgeProposalId` | UUID; URL-owned |
| `createdById` | UUID; programmatic/URL only (no user directory) |

**Default:** URL omits `status` for ACTIVE; client still sends `status=ACTIVE`. Invalid enums / non-UUIDs are dropped. No client-side content search.

---

## Cursor pagination

Infinite query + `nextCursor` + Load more. No page numbers or invented totals. Repeated-cursor guard. Next-page failure preserves rows.

---

## List / detail split

**List:** title, content preview, type, status, provenance **ids** (`sourceId`, `knowledgeProposalId`, `createdById`), timestamps. Source column uses a “View Source” link — **no Source title on list** (no N+1).

**Detail:** full content, nested Source summary (title), nested Proposal summary (title, type, reviewedAt, reviewedById), createdById as technical metadata.

---

## Trusted-state presentation

- **ACTIVE** — success-toned badge; part of current trusted memory.
- **ARCHIVED** — neutral badge; readable historical context; no archive/unarchive controls.

---

## Provenance

Detail links:

- Source → `/brains/:brainId/sources/:sourceId`
- Proposal → `/brains/:brainId/proposals/:proposalId`

No ProcessingRun detail route — not linked.

---

## Approval → Memory navigation

Approve response includes `memory: MemorySummary` with id + content, but **not** nested Source/Proposal required by `GetMemoryResponse`.

Therefore:

- show **Open trusted Memory** from in-session approve success using `memory.id`
- **do not** seed Memory detail cache from the partial summary
- invalidate Memory lists for the Brain on approve
- **Proposal detail does not expose resulting Memory id** after reload — link is session-only unless the user navigates via Memory list (`?knowledgeProposalId=` is available for URL context)

---

## Source integration

Source detail offers:

- View proposals from this Source
- View trusted Memory from this Source → `/brains/:brainId/memory?sourceId=:sourceId`

---

## Loading / empty / error

| State | Behavior |
| --- | --- |
| List loading | Skeleton |
| Empty ACTIVE | Calm “no trusted Memory yet” + link to proposals |
| Filtered empty | Reset filters |
| Initial error | Retry |
| Next-page error | Keep rows + Retry Load More |
| Detail not found | Unavailable + back to Memory |

---

## Accessibility

Table + mobile cards, text status, labeled filters, Copy feedback, provenance links with clear names, `<time dateTime>`.

---

## Backend limitations

1. List provenance is **ids only** (no Source/Proposal titles on list).
2. No Memory id on Proposal detail after reload.
3. Approve `MemorySummary` is insufficient to seed full detail cache.
4. No full-text / semantic search.
5. No versioning, archive commands, or user display names.
6. List always filters by a status (default ACTIVE).

---

## Intentionally deferred

Editing, creation forms, archive/unarchive UI, deletion, search, embeddings, related Memories, tags, comments, dashboard Memory KPI cards, Brain-wide Processing page.
