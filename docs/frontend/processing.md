# Processing

Brain-wide operational view of AI processing runs for one Brain.

Related: [sources.md](./sources.md), [workspace-context.md](./workspace-context.md), [workspace-dashboard.md](./workspace-dashboard.md).

---

## Purpose

Monitor the AI processing lifecycle across all Sources in a Brain:

```text
Source → ProcessingRun → Knowledge Proposal → Human Review → Trusted Memory
```

This page is observational at list level. Retry is available on Processing run detail (when eligible) and on Source detail.

---

## Routes

| Route | Purpose |
| --- | --- |
| `/brains/:brainId/processing` | Brain-wide processing run list |
| `/brains/:brainId/processing/:processingRunId` | Single processing run detail |

Deep link from Source detail:

```text
/brains/:brainId/processing?sourceId=:sourceId
```

Deep link from Proposal queue (filtered by run):

```text
/brains/:brainId/proposals?processingRunId=:processingRunId
```

---

## Backend endpoints

| Method | Path |
| --- | --- |
| `GET` | `/api/brains/:brainId/processing-runs` |
| `GET` | `/api/brains/:brainId/processing-runs/:processingRunId` |

Typed client: `apps/web/src/api/knowledge/processing-api.ts`.

Retry uses the existing Source-scoped mutation:

| Method | Path |
| --- | --- |
| `POST` | `/api/brains/:brainId/sources/:sourceId/processing-runs/:processingRunId/retry` |

Client: `retryProcessingRunRequest` in `sources-api.ts`. Response includes the new run `processingRun.id`.

### Response contract

```ts
type ListBrainProcessingRunsResponse = {
  items: BrainProcessingRunSummary[];
  nextCursor: string | null;
};

type BrainProcessingRunSummary = {
  id: string;
  brainId: string;
  source: { id: string; title: string | null };
  status: ProcessingRunStatus;
  trigger: ProcessingRunTrigger;
  attemptNumber: number;
  provider: string | null;
  model: string | null;
  error: { code: string } | null;
  proposalCount: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
};
```

### Status semantics

| Status | Meaning |
| --- | --- |
| `PENDING` | Waiting to be picked up by the executor |
| `RUNNING` | Currently being processed |
| `SUCCEEDED` | Processing finished successfully |
| `FAILED` | Processing ended with an error |
| `CANCELLED` | Run was cancelled |

User-facing labels use readable text (e.g. “Succeeded”, not “SUCCEEDED”). Pending rows do not imply the provider was called.

### Triggers

| Trigger | Meaning |
| --- | --- |
| `SOURCE_SUBMITTED` | Initial run after Source submission |
| `MANUAL_RETRY` | Editor retry from Source detail |

### Query parameters

| Param | Notes |
| --- | --- |
| `status` | Exact `ProcessingRunStatus` |
| `trigger` | Exact `ProcessingRunTrigger` |
| `sourceId` | UUID filter (URL-only from Source detail link) |
| `provider` | Exact provider string when set on the run |
| `cursor` | Cursor pagination |
| `limit` | Default 20, max 100 |

`createdFrom` / `createdTo` are not implemented in this MVP.

### Authorization

- Organization owner or Brain `ADMIN` / `EDITOR` / `VIEWER` can read.
- Inaccessible Brain → `404`.
- No Brain membership → `403`.
- Archived Brain → `409`.

### Known backend limitations

- `errorMessage` is never exposed; only `error.code`.
- No aggregate totals endpoint (page shows visible-row metrics only).
- Archived Sources remain visible in processing history when the Brain is active.
- No token usage, provider request id, or raw provider payloads in the detail contract.

---

## Detail response contract

```ts
type BrainProcessingRunDetail = {
  id: string;
  brainId: string;
  source: { id: string; title: string | null; status: string };
  status: ProcessingRunStatus;
  trigger: ProcessingRunTrigger;
  attemptNumber: number;
  provider: string | null;
  model: string | null;
  error: { code: string } | null;
  proposalCount: number;
  proposals: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
    createdAt: string;
  }>;
  retryEligibility: { allowed: boolean; reason: string | null };
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  cancelledAt: string | null;
};
```

Proposals are embedded in the detail response (ordered by `ordinal`, bounded to the run). No separate Proposal fetch on the detail page.

### Retry eligibility

Server-computed `retryEligibility` in the detail response. The UI does not derive eligibility from `status === FAILED` alone. When `allowed` is false, `reason` explains why (e.g. read-only access, active run in progress, Brain archived).

### Detail authorization

Same as list: organization membership, Brain access, run must belong to the Brain. Inaccessible → `404`, no membership → `403`, archived Brain → `409`. Viewers may read detail; retry requires Editor/Admin (or org owner).

---

## Query keys

```ts
processingQueryKeys.all
processingQueryKeys.lists()
processingQueryKeys.list(brainId, filters)
processingQueryKeys.details()
processingQueryKeys.detail(brainId, processingRunId)
```

Filters are normalized before entering keys. Invalid URL values are dropped.

Invalidation:

- Source submit → `processingQueryKeys.lists()` + `sourcesQueryKeys.lists()`
- Source retry → brain-scoped `processingQueryKeys.lists()` prefix + Source detail/history keys
- Detail retry → old + new detail keys, processing lists, Source detail/history, Source lists
- Terminal status transition (detail polling) → processing lists, Source detail/history, proposals lists

---

## URL filters

Visible in UI:

- `status`
- `trigger`

URL-only (no dedicated UI control in MVP):

- `sourceId` — from Source detail “View processing history”
- `provider` — supported by API but not exposed as a filter control

Default: no meaningless params in the URL. Reset clears active filters.

---

## Pagination

Infinite query with backend `nextCursor`. Ordering: `createdAt DESC, id DESC`. Load more preserves loaded rows. Repeated-cursor guard. Next-page failure keeps existing rows.

---

## Polling

**List:** When any loaded run is `PENDING` or `RUNNING`, the list polls every 12s while the document is visible. Terminal-only lists do not poll.

**Detail:** Polls every 12s while status is `PENDING` or `RUNNING` and the document is visible. Stops for `SUCCEEDED`, `FAILED`, `CANCELLED`. On transition to terminal, invalidates related processing, Source, and Proposal queries once.

Polling errors do not replace cached rows with a full-page error.

---

## Failure presentation

Failed runs show readable status plus mapped `error.code`. No stack traces, secrets, or internal `errorMessage`. Unknown codes:

```text
Processing failed. Review the Source and try again if retry is available.
```

---

## Duration

Frontend-derived from timestamps:

- `PENDING` → `—`
- No `startedAt` → `Not started`
- `RUNNING` → `startedAt` → now
- `SUCCEEDED` / `FAILED` / `CANCELLED` → `startedAt` → `completedAt` or `failedAt`

Never derived from `createdAt` as if processing had started.

---

## Lifecycle timeline (detail)

Supported events only:

```text
Created → Started → Finished
```

- `PENDING`: Created ✓, Started waiting, Finished —
- `RUNNING`: Created ✓, Started ✓, Finished in progress
- `SUCCEEDED`: Created ✓, Started ✓, Finished ✓ (uses `completedAt`)
- `FAILED`: Created ✓, Started ✓, Failed (uses `failedAt` when present)
- `CANCELLED`: uses `cancelledAt` when present; no fabricated worker/provider events

---

## Proposal integration (detail)

Section **Generated proposals** lists embedded summaries with links to `/brains/:brainId/proposals/:proposalId`. **View all proposals from this run** → `/brains/:brainId/proposals?processingRunId=:processingRunId`.

Empty copy is status-aware (pending/running vs succeeded vs failed).

Proposal detail exposes `processingRun.id` when present; **View processing run** links to detail.

---

## Source integration

Source detail includes **View processing history** → `/brains/:brainId/processing?sourceId=:sourceId`. Source-local `SourceProcessingHistory` includes **Open run** → `/brains/:brainId/processing/:processingRunId`.

Processing list rows: **View Source** and **Open run** are separate actions (no nested interactive elements).

---

## Dashboard integration

“In progress” section links **View all runs** → `/brains/:brainId/processing`. No aggregate fetch solely for dashboard counts.

---

## Permissions

Read-only for all Brain viewers. Retry on detail when `retryEligibility.allowed` (Editor/Admin or org owner, eligible run and Source).

---

## Future work

- Activity UI remains blocked without an audit/activity read API.
