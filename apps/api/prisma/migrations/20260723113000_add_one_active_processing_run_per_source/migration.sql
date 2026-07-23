-- Ensure at most one active ProcessingRun (PENDING or RUNNING) per Source.
CREATE UNIQUE INDEX "processing_runs_one_active_per_source_key"
ON "processing_runs" ("source_id")
WHERE "status" IN ('PENDING', 'RUNNING');
