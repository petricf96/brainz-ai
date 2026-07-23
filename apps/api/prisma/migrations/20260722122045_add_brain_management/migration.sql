-- CreateEnum
CREATE TYPE "brain_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "brain_role" AS ENUM ('ADMIN', 'EDITOR', 'VIEWER');

-- CreateTable
CREATE TABLE "brains" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "status" "brain_status" NOT NULL DEFAULT 'ACTIVE',
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "brains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brain_memberships" (
    "id" UUID NOT NULL,
    "brain_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "brain_role" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "brain_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "brains_organization_id_idx" ON "brains"("organization_id");

-- CreateIndex
CREATE INDEX "brain_memberships_user_id_idx" ON "brain_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "brain_memberships_brain_id_user_id_key" ON "brain_memberships"("brain_id", "user_id");

-- AddForeignKey
ALTER TABLE "brains" ADD CONSTRAINT "brains_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brain_memberships" ADD CONSTRAINT "brain_memberships_brain_id_fkey" FOREIGN KEY ("brain_id") REFERENCES "brains"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brain_memberships" ADD CONSTRAINT "brain_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
