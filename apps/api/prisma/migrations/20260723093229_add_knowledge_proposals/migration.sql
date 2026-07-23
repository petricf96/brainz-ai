-- CreateEnum
CREATE TYPE "knowledge_proposal_type" AS ENUM ('FACT', 'DECISION', 'PROCEDURE');

-- CreateEnum
CREATE TYPE "knowledge_proposal_status" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "knowledge_proposals" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "brain_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "processing_run_id" UUID NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "type" "knowledge_proposal_type" NOT NULL,
    "status" "knowledge_proposal_status" NOT NULL DEFAULT 'PENDING_REVIEW',
    "title" VARCHAR(240) NOT NULL,
    "content" TEXT NOT NULL,
    "confidence" DECIMAL(5,4),
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "rejection_reason" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "knowledge_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "knowledge_proposals_brain_id_status_created_at_idx" ON "knowledge_proposals"("brain_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "knowledge_proposals_organization_id_status_created_at_idx" ON "knowledge_proposals"("organization_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "knowledge_proposals_source_id_created_at_idx" ON "knowledge_proposals"("source_id", "created_at");

-- CreateIndex
CREATE INDEX "knowledge_proposals_processing_run_id_idx" ON "knowledge_proposals"("processing_run_id");

-- CreateIndex
CREATE INDEX "knowledge_proposals_reviewed_by_id_idx" ON "knowledge_proposals"("reviewed_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_proposals_processing_run_id_ordinal_key" ON "knowledge_proposals"("processing_run_id", "ordinal");

-- AddForeignKey
ALTER TABLE "knowledge_proposals" ADD CONSTRAINT "knowledge_proposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_proposals" ADD CONSTRAINT "knowledge_proposals_brain_id_fkey" FOREIGN KEY ("brain_id") REFERENCES "brains"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_proposals" ADD CONSTRAINT "knowledge_proposals_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_proposals" ADD CONSTRAINT "knowledge_proposals_processing_run_id_fkey" FOREIGN KEY ("processing_run_id") REFERENCES "processing_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_proposals" ADD CONSTRAINT "knowledge_proposals_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
