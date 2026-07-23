-- CreateEnum
CREATE TYPE "audit_actor_type" AS ENUM ('USER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "audit_outcome" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateTable
CREATE TABLE "audit_records" (
    "id" UUID NOT NULL,
    "action" VARCHAR(160) NOT NULL,
    "actor_type" "audit_actor_type" NOT NULL,
    "actor_id" UUID,
    "organization_id" UUID,
    "brain_id" UUID,
    "resource_type" VARCHAR(120) NOT NULL,
    "resource_id" UUID,
    "outcome" "audit_outcome" NOT NULL,
    "metadata" JSONB,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_records_organization_id_occurred_at_idx" ON "audit_records"("organization_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_records_brain_id_occurred_at_idx" ON "audit_records"("brain_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_records_actor_id_occurred_at_idx" ON "audit_records"("actor_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_records_resource_type_resource_id_idx" ON "audit_records"("resource_type", "resource_id");

-- CreateIndex
CREATE INDEX "audit_records_action_occurred_at_idx" ON "audit_records"("action", "occurred_at");
