import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import type { OutboxMessageEnvelope } from "../application/outbox-message-envelope";

type ClaimedOutboxRow = {
  id: string;
  event_name: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: unknown;
  occurred_at: Date;
  attempts: number;
};

@Injectable()
export class OutboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  async claimBatch(options: {
    batchSize: number;
    lockTimeoutMs: number;
    workerId: string;
  }): Promise<OutboxMessageEnvelope[]> {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - options.lockTimeoutMs);

    const rows = await this.prisma.$queryRaw<ClaimedOutboxRow[]>(Prisma.sql`
      WITH candidates AS (
        SELECT id
        FROM outbox_messages
        WHERE (
          (status = CAST('PENDING' AS outbox_message_status) AND available_at <= ${now})
          OR (
            status = CAST('PROCESSING' AS outbox_message_status)
            AND locked_at IS NOT NULL
            AND locked_at < ${staleBefore}
          )
        )
        ORDER BY created_at ASC
        LIMIT ${options.batchSize}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE outbox_messages AS message
      SET
        status = CAST('PROCESSING' AS outbox_message_status),
        locked_at = ${now},
        locked_by = ${options.workerId},
        attempts = message.attempts + 1,
        updated_at = ${now}
      FROM candidates
      WHERE message.id = candidates.id
      RETURNING
        message.id,
        message.event_name,
        message.aggregate_type,
        message.aggregate_id,
        message.payload,
        message.occurred_at,
        message.attempts
    `);

    return rows.map((row) => ({
      id: row.id,
      eventName: row.event_name,
      aggregateType: row.aggregate_type,
      aggregateId: row.aggregate_id,
      payload: row.payload,
      occurredAt: row.occurred_at,
      attempts: row.attempts,
    }));
  }

  async markProcessed(options: {
    messageId: string;
    workerId: string;
  }): Promise<boolean> {
    const now = new Date();

    const updated = await this.prisma.outboxMessage.updateMany({
      where: {
        id: options.messageId,
        status: "PROCESSING",
        lockedBy: options.workerId,
      },
      data: {
        status: "PROCESSED",
        processedAt: now,
        lockedAt: null,
        lockedBy: null,
        lastError: null,
      },
    });

    return updated.count === 1;
  }

  async markFailed(options: {
    messageId: string;
    workerId: string;
    attempts: number;
    maxAttempts: number;
    lastError: string;
    availableAt: Date;
  }): Promise<"PENDING" | "DEAD_LETTER" | null> {
    const now = new Date();
    const deadLetter = options.attempts >= options.maxAttempts;

    if (deadLetter) {
      const updated = await this.prisma.outboxMessage.updateMany({
        where: {
          id: options.messageId,
          status: "PROCESSING",
          lockedBy: options.workerId,
        },
        data: {
          status: "DEAD_LETTER",
          deadLetteredAt: now,
          lastError: options.lastError,
          lockedAt: null,
          lockedBy: null,
          availableAt: options.availableAt,
        },
      });

      return updated.count === 1 ? "DEAD_LETTER" : null;
    }

    const updated = await this.prisma.outboxMessage.updateMany({
      where: {
        id: options.messageId,
        status: "PROCESSING",
        lockedBy: options.workerId,
      },
      data: {
        status: "PENDING",
        lastError: options.lastError,
        lockedAt: null,
        lockedBy: null,
        availableAt: options.availableAt,
      },
    });

    return updated.count === 1 ? "PENDING" : null;
  }
}
