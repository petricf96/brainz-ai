-- CreateEnum
CREATE TYPE "memory_type" AS ENUM ('FACT', 'DECISION', 'PROCEDURE');

-- CreateEnum
CREATE TYPE "memory_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "memories" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "brain_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "knowledge_proposal_id" UUID NOT NULL,
    "type" "memory_type" NOT NULL,
    "status" "memory_status" NOT NULL DEFAULT 'ACTIVE',
    "title" VARCHAR(240) NOT NULL,
    "content" TEXT NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "memories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "memories_knowledge_proposal_id_key" ON "memories"("knowledge_proposal_id");

-- CreateIndex
CREATE INDEX "memories_brain_id_status_created_at_idx" ON "memories"("brain_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "memories_organization_id_status_created_at_idx" ON "memories"("organization_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "memories_source_id_idx" ON "memories"("source_id");

-- CreateIndex
CREATE INDEX "memories_created_by_id_idx" ON "memories"("created_by_id");

-- AddForeignKey
ALTER TABLE "memories" ADD CONSTRAINT "memories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memories" ADD CONSTRAINT "memories_brain_id_fkey" FOREIGN KEY ("brain_id") REFERENCES "brains"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memories" ADD CONSTRAINT "memories_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memories" ADD CONSTRAINT "memories_knowledge_proposal_id_fkey" FOREIGN KEY ("knowledge_proposal_id") REFERENCES "knowledge_proposals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memories" ADD CONSTRAINT "memories_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
