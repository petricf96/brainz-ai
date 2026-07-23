import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { OutboxWriter } from "../../../../infrastructure/outbox/persistence/outbox.writer";
import { SOURCE_SUBMITTED_V1 } from "../../../../integration-events/knowledge/source-submitted.v1";
import { SOURCE_SUBMITTED_AUDIT_ACTION } from "../../../audit/application/audit-actions";
import { AuditWriter } from "../../../audit/application/audit-writer";
import { BrainAccessPolicy } from "../../../brain-management/application/access/brain-access-policy";
import type { SubmitPlainTextSourceInput } from "./submit-plain-text-source.input";
import type { SubmitPlainTextSourceResult } from "./submit-plain-text-source.result";
import {
  MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH,
  MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH,
  normalizeOptionalSourceTitle,
} from "./submit-plain-text-source.rules";
import { InvalidSourceContentError } from "../../knowledge.errors";

@Injectable()
export class SubmitPlainTextSourceUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
    private readonly auditWriter: AuditWriter,
    private readonly outboxWriter: OutboxWriter,
  ) {}

  async execute(
    input: SubmitPlainTextSourceInput,
  ): Promise<SubmitPlainTextSourceResult> {
    const title = normalizeOptionalSourceTitle(input.title);
    const content = input.content.trim();

    if (content.length === 0) {
      throw new InvalidSourceContentError("Source content must not be empty");
    }

    if (content.length > MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH) {
      throw new InvalidSourceContentError(
        `Source content must be at most ${MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH} characters`,
      );
    }

    if (title !== null && title.length > MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH) {
      throw new InvalidSourceContentError(
        `Source title must be at most ${MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH} characters`,
      );
    }

    const access = await this.brainAccessPolicy.requireEditorAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const source = await this.prisma.$transaction(async (tx) => {
      const createdSource = await tx.source.create({
        data: {
          brainId: access.brainId,
          type: "PLAIN_TEXT",
          status: "ACTIVE",
          title,
          content,
          submittedById: access.actorUserId,
        },
      });

      await this.auditWriter.write(tx, {
        action: SOURCE_SUBMITTED_AUDIT_ACTION,
        actor: {
          type: "USER",
          id: access.actorUserId,
        },
        scope: {
          organizationId: access.organizationId,
          brainId: access.brainId,
        },
        resource: {
          type: "source",
          id: createdSource.id,
        },
        outcome: "SUCCESS",
        metadata: {
          sourceType: "PLAIN_TEXT",
          hasTitle: createdSource.title !== null,
          contentLength: createdSource.content.length,
        },
      });

      await this.outboxWriter.enqueue(tx, {
        eventName: SOURCE_SUBMITTED_V1,
        aggregateType: "source",
        aggregateId: createdSource.id,
        payload: {
          sourceId: createdSource.id,
          brainId: access.brainId,
          organizationId: access.organizationId,
          sourceType: "PLAIN_TEXT",
          submittedByUserId: access.actorUserId,
        },
      });

      return createdSource;
    });

    return {
      id: source.id,
      brainId: source.brainId,
      type: "PLAIN_TEXT",
      status: "ACTIVE",
      title: source.title,
      content: source.content,
      submittedById: source.submittedById,
      createdAt: source.createdAt.toISOString(),
    };
  }
}
