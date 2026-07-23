import { Injectable, OnModuleInit } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../../infrastructure/database/prisma.service";
import type { OutboxMessageEnvelope } from "../../../infrastructure/outbox/application/outbox-message-envelope";
import type { OutboxMessageHandler } from "../../../infrastructure/outbox/application/outbox-message-handler";
import { OutboxHandlerRegistry } from "../../../infrastructure/outbox/application/outbox-handler.registry";
import {
  SOURCE_SUBMITTED_V1,
  parseSourceSubmittedV1Payload,
  type SourceSubmittedV1Payload,
} from "../../../integration-events/knowledge/source-submitted.v1";
import { PROCESSING_RUN_CREATED_AUDIT_ACTION } from "../../audit/application/audit-actions";
import { AuditWriter } from "../../audit/application/audit-writer";
import {
  INITIAL_SOURCE_SUBMITTED_ATTEMPT_NUMBER,
  SOURCE_SUBMITTED_HANDLER_NAME,
} from "../application/processing-runs/processing-run.constants";
import {
  SourceEventInconsistencyError,
  SourceNotActiveForProcessingError,
  SourceNotFoundForProcessingError,
} from "../application/processing-runs/processing-run.errors";

function uniqueConflictTargets(
  error: Prisma.PrismaClientKnownRequestError,
): string[] {
  const target = error.meta?.target;

  if (Array.isArray(target)) {
    return target.map(String);
  }

  if (typeof target === "string") {
    return [target];
  }

  return [];
}

function isUniqueConflictOn(
  error: Prisma.PrismaClientKnownRequestError,
  fields: string[],
): boolean {
  const targets = uniqueConflictTargets(error).map((value) =>
    value.toLowerCase(),
  );

  return fields.every((field) =>
    targets.some(
      (target) =>
        target.includes(field.toLowerCase()) ||
        target.includes(field.replace(/[A-Z]/g, "_$&").toLowerCase()),
    ),
  );
}

@Injectable()
export class SourceSubmittedV1Handler
  implements OutboxMessageHandler, OnModuleInit
{
  readonly eventName = SOURCE_SUBMITTED_V1;

  constructor(
    private readonly prisma: PrismaService,
    private readonly handlerRegistry: OutboxHandlerRegistry,
    private readonly auditWriter: AuditWriter,
  ) {}

  onModuleInit(): void {
    this.handlerRegistry.register(this);
  }

  async handle(message: OutboxMessageEnvelope): Promise<void> {
    const payload = parseSourceSubmittedV1Payload(message.payload);
    await this.assertEventMatchesSource(payload);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.processedOutboxMessage.create({
          data: {
            messageId: message.id,
            handlerName: SOURCE_SUBMITTED_HANDLER_NAME,
          },
        });

        const processingRun = await tx.processingRun.create({
          data: {
            sourceId: payload.sourceId,
            brainId: payload.brainId,
            status: "PENDING",
            trigger: "SOURCE_SUBMITTED",
            requestedById: payload.submittedByUserId,
            attemptNumber: INITIAL_SOURCE_SUBMITTED_ATTEMPT_NUMBER,
          },
        });

        await this.auditWriter.write(tx, {
          action: PROCESSING_RUN_CREATED_AUDIT_ACTION,
          actor: {
            type: "SYSTEM",
          },
          scope: {
            organizationId: payload.organizationId,
            brainId: payload.brainId,
          },
          resource: {
            type: "processing-run",
            id: processingRun.id,
          },
          outcome: "SUCCESS",
          metadata: {
            sourceId: payload.sourceId,
            trigger: "SOURCE_SUBMITTED",
            attemptNumber: INITIAL_SOURCE_SUBMITTED_ATTEMPT_NUMBER,
          },
        });
      });
    } catch (error) {
      await this.handleUniqueConflict(error, message, payload);
    }
  }

  private async assertEventMatchesSource(
    payload: SourceSubmittedV1Payload,
  ): Promise<void> {
    const source = await this.prisma.source.findUnique({
      where: { id: payload.sourceId },
      select: {
        id: true,
        brainId: true,
        type: true,
        status: true,
        submittedById: true,
        brain: {
          select: {
            organizationId: true,
          },
        },
      },
    });

    if (!source) {
      throw new SourceNotFoundForProcessingError();
    }

    if (source.id !== payload.sourceId) {
      throw new SourceEventInconsistencyError(
        "SourceSubmitted.v1 sourceId does not match persisted Source",
      );
    }

    if (source.brainId !== payload.brainId) {
      throw new SourceEventInconsistencyError(
        "SourceSubmitted.v1 brainId does not match persisted Source",
      );
    }

    if (source.type !== "PLAIN_TEXT") {
      throw new SourceEventInconsistencyError(
        "SourceSubmitted.v1 only supports PLAIN_TEXT sources",
      );
    }

    if (source.type !== payload.sourceType) {
      throw new SourceEventInconsistencyError(
        "SourceSubmitted.v1 sourceType does not match persisted Source",
      );
    }

    if (source.submittedById !== payload.submittedByUserId) {
      throw new SourceEventInconsistencyError(
        "SourceSubmitted.v1 submittedByUserId does not match persisted Source",
      );
    }

    if (source.status !== "ACTIVE") {
      throw new SourceNotActiveForProcessingError();
    }

    if (source.brain.organizationId !== payload.organizationId) {
      throw new SourceEventInconsistencyError(
        "SourceSubmitted.v1 organizationId does not match Source Brain organization",
      );
    }
  }

  private async handleUniqueConflict(
    error: unknown,
    message: OutboxMessageEnvelope,
    payload: SourceSubmittedV1Payload,
  ): Promise<void> {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== "P2002"
    ) {
      throw error;
    }

    if (isUniqueConflictOn(error, ["message_id"])) {
      const existingMarker = await this.prisma.processedOutboxMessage.findUnique(
        {
          where: { messageId: message.id },
        },
      );

      if (existingMarker?.handlerName === SOURCE_SUBMITTED_HANDLER_NAME) {
        return;
      }
    }

    if (
      isUniqueConflictOn(error, ["source_id", "attempt_number"]) ||
      isUniqueConflictOn(error, ["sourceId", "attemptNumber"])
    ) {
      await this.acknowledgeDuplicateInitialRun(message, payload);
      return;
    }

    // Fallback: inspect existing rows when Prisma target metadata is incomplete.
    const existingMarker = await this.prisma.processedOutboxMessage.findUnique({
      where: { messageId: message.id },
    });

    if (existingMarker?.handlerName === SOURCE_SUBMITTED_HANDLER_NAME) {
      return;
    }

    const existingRun = await this.prisma.processingRun.findUnique({
      where: {
        sourceId_attemptNumber: {
          sourceId: payload.sourceId,
          attemptNumber: INITIAL_SOURCE_SUBMITTED_ATTEMPT_NUMBER,
        },
      },
    });

    if (
      existingRun &&
      existingRun.trigger === "SOURCE_SUBMITTED" &&
      existingRun.attemptNumber === INITIAL_SOURCE_SUBMITTED_ATTEMPT_NUMBER
    ) {
      await this.acknowledgeDuplicateInitialRun(message, payload);
      return;
    }

    throw error;
  }

  private async acknowledgeDuplicateInitialRun(
    message: OutboxMessageEnvelope,
    payload: SourceSubmittedV1Payload,
  ): Promise<void> {
    const existingRun = await this.prisma.processingRun.findUnique({
      where: {
        sourceId_attemptNumber: {
          sourceId: payload.sourceId,
          attemptNumber: INITIAL_SOURCE_SUBMITTED_ATTEMPT_NUMBER,
        },
      },
    });

    if (
      !existingRun ||
      existingRun.trigger !== "SOURCE_SUBMITTED" ||
      existingRun.attemptNumber !== INITIAL_SOURCE_SUBMITTED_ATTEMPT_NUMBER ||
      existingRun.brainId !== payload.brainId ||
      existingRun.requestedById !== payload.submittedByUserId
    ) {
      throw new SourceEventInconsistencyError(
        "Conflicting ProcessingRun exists for SourceSubmitted.v1",
      );
    }

    try {
      await this.prisma.processedOutboxMessage.create({
        data: {
          messageId: message.id,
          handlerName: SOURCE_SUBMITTED_HANDLER_NAME,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existingMarker =
          await this.prisma.processedOutboxMessage.findUnique({
            where: { messageId: message.id },
          });

        if (existingMarker?.handlerName === SOURCE_SUBMITTED_HANDLER_NAME) {
          return;
        }
      }

      throw error;
    }
  }
}
