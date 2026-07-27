# Infrastructure reliability

Operational guidance for outbox processing, background workers, and sensitive error handling.

## Worker topology

Background work runs **in-process** inside each NestJS API instance. There is no leader election or distributed lock beyond PostgreSQL row claiming (`FOR UPDATE SKIP LOCKED`).

Coordination is safe across replicas, but **every enabled replica polls independently**. For production, split roles:

### HTTP replicas (stateless API)

Handle HTTP only. Disable in-process workers:

```env
OUTBOX_PROCESSOR_ENABLED=false
PROCESSING_EXECUTOR_ENABLED=false
```

### Worker replicas (background processing)

Run the same API image with workers enabled:

```env
OUTBOX_PROCESSOR_ENABLED=true
PROCESSING_EXECUTOR_ENABLED=true
GEMINI_API_KEY=<required when processing is enabled>
```

**Defaults unchanged:** local development keeps workers enabled in `.env.example` so `pnpm dev` processes sources without extra setup. Production should explicitly configure replica roles rather than relying on defaults.

## Ownership-safe outbox finalization

Outbox messages use `locked_by` (worker ID) set at claim time. Finalization is ownership-gated:

- `markProcessed({ messageId, workerId })` — `updateMany` where `status = PROCESSING AND locked_by = workerId`
- `markFailed({ messageId, workerId, ... })` — same ownership predicate

If a stale worker finishes after another worker reclaimed the message, finalize returns `false` / `null` and the processor logs a lost-ownership warning. **Terminal states (`PROCESSED`, `DEAD_LETTER`) cannot be overwritten by a stale owner.**

This mirrors ProcessingRun `executionToken` fencing without adding a separate claim token column.

### Stale worker handling

1. Worker A claims message (`locked_by = A`).
2. Lock expires (`OUTBOX_LOCK_TIMEOUT_MS`).
3. Worker B reclaims (`locked_by = B`, `attempts` incremented).
4. Worker B completes → `markProcessed` succeeds.
5. Worker A resumes → `markFailed` / `markProcessed` no-op (ownership mismatch).

Handler idempotency via `processed_outbox_messages` remains the backstop for duplicate delivery attempts.

## Sensitive error sanitization

Shared utility: `apps/api/src/infrastructure/sensitive-error/sanitize-sensitive-error.ts`

### Used by

- Outbox processor (persisted `last_error`, poll failure logs)
- Processing run executor (persisted `error_message`, debug logs)
- Gemini error mapper (mapped error messages)
- Gemini processing engine (failure warn logs)

### Redaction patterns

- Database connection URLs (`postgresql://`, `postgres://`, `mysql://`, `mongodb://`)
- `Authorization:` / `authorization=` values
- `Bearer` tokens
- JWT-shaped strings (`eyJ...`)
- Google AI keys (`AIza...`)
- `password=`, `token=`, `secret=`, `api_key=`, `access_token=`, `refresh_token=`
- `Cookie:` / `Set-Cookie:` values

Messages are trimmed, whitespace-normalized, and truncated to 2 000 characters.

User-facing processing error **codes** are unchanged; only message text is redacted before persistence or logging.

## Related configuration

| Variable | Purpose |
|----------|---------|
| `OUTBOX_LOCK_TIMEOUT_MS` | Stale `PROCESSING` reclaim threshold |
| `OUTBOX_MAX_ATTEMPTS` | Dead-letter after N claim attempts |
| `PROCESSING_LEASE_DURATION_MS` | ProcessingRun stale reclaim (separate subsystem) |

See `apps/api/.env.example` for development defaults.
