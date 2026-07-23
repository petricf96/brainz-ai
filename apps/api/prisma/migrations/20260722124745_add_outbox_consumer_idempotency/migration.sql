-- CreateTable
CREATE TABLE "processed_outbox_messages" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "handler_name" VARCHAR(160) NOT NULL,
    "processed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processed_outbox_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "processed_outbox_messages_message_id_key" ON "processed_outbox_messages"("message_id");

-- CreateIndex
CREATE INDEX "processed_outbox_messages_handler_name_idx" ON "processed_outbox_messages"("handler_name");
