-- CreateEnum
CREATE TYPE "source_type" AS ENUM ('PLAIN_TEXT');

-- CreateEnum
CREATE TYPE "source_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "sources" (
    "id" UUID NOT NULL,
    "brain_id" UUID NOT NULL,
    "type" "source_type" NOT NULL,
    "status" "source_status" NOT NULL DEFAULT 'ACTIVE',
    "title" VARCHAR(240),
    "content" TEXT NOT NULL,
    "submitted_by_id" UUID NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sources_brain_id_created_at_idx" ON "sources"("brain_id", "created_at");

-- CreateIndex
CREATE INDEX "sources_submitted_by_id_idx" ON "sources"("submitted_by_id");

-- CreateIndex
CREATE INDEX "sources_brain_id_status_idx" ON "sources"("brain_id", "status");

-- AddForeignKey
ALTER TABLE "sources" ADD CONSTRAINT "sources_brain_id_fkey" FOREIGN KEY ("brain_id") REFERENCES "brains"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sources" ADD CONSTRAINT "sources_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
