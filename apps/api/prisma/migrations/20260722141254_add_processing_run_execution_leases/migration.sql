-- AlterTable
ALTER TABLE "processing_runs" ADD COLUMN     "execution_token" UUID,
ADD COLUMN     "lease_expires_at" TIMESTAMPTZ(3),
ADD COLUMN     "locked_at" TIMESTAMPTZ(3),
ADD COLUMN     "locked_by" VARCHAR(120);

-- CreateIndex
CREATE INDEX "processing_runs_status_lease_expires_at_idx" ON "processing_runs"("status", "lease_expires_at");
