# Sources

Plain-text Source MVP for BRAINZ. Operational list, submit, detail, processing history, and retry.

Authoritative backend review: [frontend-read-model-review.md](../backend/frontend-read-model-review.md).  
Related: [workspace-context.md](./workspace-context.md), [workspace-dashboard.md](./workspace-dashboard.md), [ADR-021](../decisions/ADR-021-frontend-design-system-and-ux-principles.md).

---

## Routes

| Route | Purpose |
| --- | --- |
| `/brains/:brainId/sources` | Source list + filters + submit |
| `/brains/:brainId/sources/:sourceId` | Source detail + history + retry |

Archived Brains redirect operational Source routes to overview via existing workspace gate. Missing/inaccessible Brains use unavailable UI.

Switching Brain from Source detail navigates to the new Brain’s Sources list (source ids are not portable).

---

## Backend endpoints

| Method | Path |
| --- | --- |
| `GET` | `/api/brains/:brainId/sources` |
| `POST` | `/api/brains/:brainId/sources` |
| `GET` | `/api/brains/:brainId/sources/:sourceId` |
| `GET` | `/api/brains/:brainId/sources/:sourceId/processing-runs` |
| `POST` | `/api/brains/:brainId/sources/:sourceId/processing-runs/:processingRunId/retry` |

Typed clients: `apps/web/src/api/knowledge/sources-api.ts`.

Submit body: `{ title?: string \| null; content: string }` (plain text JSON, not multipart).  
Limits (backend): title ≤ 240, content ≤ 100_000 characters.

---

## Query keys

```ts
sourcesQueryKeys.list(brainId, filters)
sourcesQueryKeys.detail(brainId, sourceId)
sourcesQueryKeys.processingRuns(brainId, sourceId, filters)
```

Dashboard Source queries reuse `sourcesQueryKeys.list` / `sourcesListQueryOptions` for the same Brain and filters.

---

## List filters

URL search params (validated):

- `processingStatus` — includes `NOT_PROCESSED`
- `type` — currently `PLAIN_TEXT`
- `status` — `ACTIVE` \| `ARCHIVED` (omit = backend default active)

Invalid values are dropped. Changing filters resets the infinite-query page chain via query keys. No client-only title search.

---

## Cursor pagination

Infinite query with backend `nextCursor`. Load more (no page numbers, no invented totals). Repeated-cursor guard stops loops. Next-page failure keeps loaded rows and offers Retry Load More.

---

## Submit

Dialog form (RHF + Zod). On success: close dialog, invalidate Source lists for all filters of that feature (`sourcesQueryKeys.lists()`), which also refreshes dashboard Source sections for the same Brain.

---

## Detail, content, history

- Detail shows metadata, latest processing, proposal counts, full plain-text content (`whitespace-pre-wrap`, no HTML).
- Proposal counts section links to `/brains/:brainId/proposals?sourceId=:sourceId` (Knowledge Proposal queue filtered to this Source).
- Also links to `/brains/:brainId/memory?sourceId=:sourceId` for trusted Memory from this Source.
- Links to `/brains/:brainId/processing?sourceId=:sourceId` for Brain-wide processing history filtered to this Source.
- Per-run **Open run** in `SourceProcessingHistory` → `/brains/:brainId/processing/:processingRunId`.
- History is an independent infinite query; failure does not erase detail.
- Content size assumption: up to 100k characters; bounded scroll container on detail.

---

## Polling

Source detail refetches every **12s** while latest run is `PENDING` or `RUNNING`, document is visible, and the page is mounted. History is refetched via invalidation after retry; no second timer.

List page does not poll.

---

## Retry eligibility

Backend has no `retryEligible` field.

Frontend helper `isProcessingRunRetryable` allows UI when latest status is **`FAILED` or `CANCELLED`**, and `canRetryProcessing(accessRole)` is true (`ORGANIZATION_OWNER` \| `ADMIN` \| `EDITOR`).

**Final authority is the backend** (409 conflicts). UI may still show Retry when the run is no longer latest; conflict messaging explains that.

---

## Permissions

Presentation only:

- Viewer: browse, read-only label, no Add/Retry
- Editor / Admin / Org owner: Add Source + Retry when inferred eligible

---

## Invalidation

After submit or retry:

- invalidate `sourcesQueryKeys.lists()` (covers dashboard Source lists)
- invalidate `processingQueryKeys.lists()` (Brain-wide Processing page)
- retry also invalidates detail + processing-runs for that Source

No cross-Brain invalidation beyond list key prefix scoped by brain id inside each query.

---

## Loading / empty / error

- List skeleton preserves page shape
- Empty Brain vs filtered empty are distinct
- Section/history failures are partial
- 404 Source → unavailable copy (no existence leak)

---

## Intentionally deferred

File/URL upload, batch submit, ProcessingRun detail, Source edit/delete/archive, WebSockets, progress percentages.

Brain-wide Processing: see [processing.md](./processing.md).

Proposal review is documented in [knowledge-proposals.md](./knowledge-proposals.md).

---

## Code map

| Area | Path |
| --- | --- |
| API | `apps/web/src/api/knowledge/sources-api.ts` |
| Keys / queries / mutations | `apps/web/src/features/sources/api/` |
| Presentation / filters | `apps/web/src/features/sources/model/` |
| UI | `apps/web/src/features/sources/components/` |
| Pages | `apps/web/src/features/sources/pages/` |
