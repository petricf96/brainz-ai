import { Injectable, OnModuleInit } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { OutboxMessageEnvelope } from "../../../infrastructure/outbox/application/outbox-message-envelope";
import type { OutboxMessageHandler } from "../../../infrastructure/outbox/application/outbox-message-handler";
import { OutboxHandlerRegistry } from "../../../infrastructure/outbox/application/outbox-handler.registry";
import { PrismaService } from "../../../infrastructure/database/prisma.service";
import {
  ORGANIZATION_CREATED_V1,
  parseOrganizationCreatedV1Payload,
} from "../../../integration-events/identity-organization/organization-created.v1";

const HANDLER_NAME = "brain-management.organization-created-v1";
const COMPANY_BRAIN_NAME = "Company Brain";

@Injectable()
export class OrganizationCreatedV1Handler
  implements OutboxMessageHandler, OnModuleInit
{
  readonly eventName = ORGANIZATION_CREATED_V1;

  constructor(
    private readonly prisma: PrismaService,
    private readonly handlerRegistry: OutboxHandlerRegistry,
  ) {}

  onModuleInit(): void {
    this.handlerRegistry.register(this);
  }

  async handle(message: OutboxMessageEnvelope): Promise<void> {
    const payload = parseOrganizationCreatedV1Payload(message.payload);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.processedOutboxMessage.create({
          data: {
            messageId: message.id,
            handlerName: HANDLER_NAME,
          },
        });

        await tx.brain.create({
          data: {
            organizationId: payload.organizationId,
            name: COMPANY_BRAIN_NAME,
            status: "ACTIVE",
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existing = await this.prisma.processedOutboxMessage.findUnique({
          where: { messageId: message.id },
        });

        if (existing?.handlerName === HANDLER_NAME) {
          return;
        }
      }

      throw error;
    }
  }
}
