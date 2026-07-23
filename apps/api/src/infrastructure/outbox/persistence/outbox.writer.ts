import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { EnqueueOutboxMessageInput } from "../application/enqueue-outbox-message.input";

export type EnqueueOutboxMessageResult = {
  id: string;
};

@Injectable()
export class OutboxWriter {
  async enqueue(
    tx: Prisma.TransactionClient,
    input: EnqueueOutboxMessageInput,
  ): Promise<EnqueueOutboxMessageResult> {
    const message = await tx.outboxMessage.create({
      data: {
        eventName: input.eventName,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        payload: input.payload as Prisma.InputJsonValue,
        status: "PENDING",
        attempts: 0,
        availableAt: input.availableAt ?? new Date(),
        occurredAt: input.occurredAt ?? new Date(),
      },
      select: {
        id: true,
      },
    });

    return { id: message.id };
  }
}
