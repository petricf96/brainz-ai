-- CreateEnum
CREATE TYPE "processing_run_status" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "processing_run_trigger" AS ENUM ('SOURCE_SUBMITTED', 'MANUAL_RETRY');

-- CreateTable
CREATE TABLE "processing_runs" (
    "id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "brain_id" UUID NOT NULL,
    "status" "processing_run_status" NOT NULL DEFAULT 'PENDING',
    "trigger" "processing_run_trigger" NOT NULL,
    "requested_by_id" UUID,
    "attempt_number" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "failed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "error_code" VARCHAR(120),
    "error_message" TEXT,
    "provider" VARCHAR(120),
    "model" VARCHAR(160),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "processing_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "processing_runs_source_id_created_at_idx" ON "processing_runs"("source_id", "created_at");

-- CreateIndex
CREATE INDEX "processing_runs_brain_id_status_idx" ON "processing_runs"("brain_id", "status");

-- CreateIndex
CREATE INDEX "processing_runs_status_created_at_idx" ON "processing_runs"("status", "created_at");

-- CreateIndex
CREATE INDEX "processing_runs_requested_by_id_idx" ON "processing_runs"("requested_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "processing_runs_source_id_attempt_number_key" ON "processing_runs"("source_id", "attempt_number");

-- AddForeignKey
ALTER TABLE "processing_runs" ADD CONSTRAINT "processing_runs_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processing_runs" ADD CONSTRAINT "processing_runs_brain_id_fkey" FOREIGN KEY ("brain_id") REFERENCES "brains"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processing_runs" ADD CONSTRAINT "processing_runs_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
