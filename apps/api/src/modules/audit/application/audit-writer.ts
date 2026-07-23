import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { WriteAuditRecordInput } from "./audit-record.input";

export type WriteAuditRecordResult = {
  id: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ACTOR_TYPES = new Set(["USER", "SYSTEM"]);
const OUTCOMES = new Set(["SUCCESS", "FAILURE"]);

function assertNonEmptyBoundedString(
  value: string,
  fieldName: string,
  maxLength: number,
): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${fieldName} must be a non-empty string`);
  }

  if (value.length > maxLength) {
    throw new Error(`${fieldName} must be at most ${maxLength} characters`);
  }
}

function assertOptionalUuid(value: string | undefined, fieldName: string): void {
  if (value === undefined) {
    return;
  }

  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new Error(`${fieldName} must be a valid UUID`);
  }
}

function assertJsonSerializable(metadata: Record<string, unknown>): void {
  try {
    JSON.stringify(metadata);
  } catch {
    throw new Error("metadata must be JSON-serializable");
  }
}

function validateWriteAuditRecordInput(input: WriteAuditRecordInput): void {
  assertNonEmptyBoundedString(input.action, "action", 160);

  if (!ACTOR_TYPES.has(input.actor.type)) {
    throw new Error('actor.type must be "USER" or "SYSTEM"');
  }

  if (input.actor.type === "USER") {
    if (typeof input.actor.id !== "string" || input.actor.id.length === 0) {
      throw new Error("USER actors require an actor ID");
    }
    assertOptionalUuid(input.actor.id, "actor.id");
  } else {
    assertOptionalUuid(input.actor.id, "actor.id");
  }

  assertOptionalUuid(input.scope?.organizationId, "scope.organizationId");
  assertOptionalUuid(input.scope?.brainId, "scope.brainId");

  assertNonEmptyBoundedString(input.resource.type, "resource.type", 120);
  assertOptionalUuid(input.resource.id, "resource.id");

  if (!OUTCOMES.has(input.outcome)) {
    throw new Error('outcome must be "SUCCESS" or "FAILURE"');
  }

  if (input.metadata !== undefined) {
    if (
      input.metadata === null ||
      typeof input.metadata !== "object" ||
      Array.isArray(input.metadata)
    ) {
      throw new Error("metadata must be a plain object when provided");
    }

    assertJsonSerializable(input.metadata);
  }
}

@Injectable()
export class AuditWriter {
  async write(
    tx: Prisma.TransactionClient,
    input: WriteAuditRecordInput,
  ): Promise<WriteAuditRecordResult> {
    validateWriteAuditRecordInput(input);

    const record = await tx.auditRecord.create({
      data: {
        action: input.action,
        actorType: input.actor.type,
        actorId: input.actor.id,
        organizationId: input.scope?.organizationId,
        brainId: input.scope?.brainId,
        resourceType: input.resource.type,
        resourceId: input.resource.id,
        outcome: input.outcome,
        metadata:
          input.metadata === undefined
            ? undefined
            : (input.metadata as Prisma.InputJsonValue),
        occurredAt: input.occurredAt ?? new Date(),
      },
      select: {
        id: true,
      },
    });

    return { id: record.id };
  }
}
