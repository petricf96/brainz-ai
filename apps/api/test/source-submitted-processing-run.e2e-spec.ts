import type { INestApplication } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import { OutboxHandlerRegistry } from "../src/infrastructure/outbox/application/outbox-handler.registry";
import { OutboxProcessor } from "../src/infrastructure/outbox/processing/outbox.processor";
import { OutboxWriter } from "../src/infrastructure/outbox/persistence/outbox.writer";
import { SOURCE_SUBMITTED_V1 } from "../src/integration-events/knowledge/source-submitted.v1";
import { PROCESSING_RUN_CREATED_AUDIT_ACTION } from "../src/modules/audit/application/audit-actions";
import { AuditWriter } from "../src/modules/audit/application/audit-writer";
import { SOURCE_SUBMITTED_HANDLER_NAME } from "../src/modules/knowledge/application/processing-runs/processing-run.constants";
import { SourceSubmittedV1Handler } from "../src/modules/knowledge/integration/source-submitted-v1.handler";
import {
  bearer,
  createTestApp,
  registerUser,
  resetDatabase,
} from "./test-utils";

describe("SourceSubmitted.v1 ProcessingRun foundation (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let processor: OutboxProcessor;
  let handler: SourceSubmittedV1Handler;
  let registry: OutboxHandlerRegistry;
  let auditWriter: AuditWriter;
  let outboxWriter: OutboxWriter;

  beforeAll(async () => {
    ({ app, moduleFixture } = await createTestApp());

    prisma = moduleFixture.get(PrismaService);
    processor = moduleFixture.get(OutboxProcessor);
    handler = moduleFixture.get(SourceSubmittedV1Handler);
    registry = moduleFixture.get(OutboxHandlerRegistry);
    auditWriter = moduleFixture.get(AuditWriter);
    outboxWriter = moduleFixture.get(OutboxWriter);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await app.close();
  });

  async function createUser(email: string) {
    const session = await registerUser(app, { email, displayName: email });
    return { id: session.user.id, accessToken: session.accessToken };
  }

  async function createOrganizationWithCompanyBrain(ownerAccessToken: string) {
    const organization = await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(ownerAccessToken))
      .send({ name: "Processing Org" })
      .expect(201);

    await processor.processBatch();

    const brain = await prisma.brain.findFirstOrThrow({
      where: { organizationId: organization.body.id },
    });

    return {
      organizationId: organization.body.id as string,
      brainId: brain.id,
    };
  }

  async function submitSource(brainId: string, actorAccessToken: string) {
    const response = await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(actorAccessToken))
      .send({
        title: "Decision note",
        content: "We decided to use PostgreSQL for the MVP.",
      })
      .expect(201);

    return response.body as {
      id: string;
      brainId: string;
      submittedById: string;
    };
  }

  function toEnvelope(message: {
    id: string;
    eventName: string;
    aggregateType: string;
    aggregateId: string;
    payload: unknown;
    occurredAt: Date;
    attempts: number;
  }) {
    return {
      id: message.id,
      eventName: message.eventName,
      aggregateType: message.aggregateType,
      aggregateId: message.aggregateId,
      payload: message.payload,
      occurredAt: message.occurredAt,
      attempts: message.attempts,
    };
  }

  it("creates no ProcessingRun before outbox processing when polling is disabled", async () => {
    const owner = await createUser("owner-before-process@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    expect(processor.isPolling).toBe(false);
    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(0);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { eventName: SOURCE_SUBMITTED_V1, aggregateId: source.id },
    });
    expect(message.status).toBe("PENDING");
  });

  it("creates one PENDING ProcessingRun with SOURCE_SUBMITTED trigger and attempt 1", async () => {
    const owner = await createUser("owner-create-run@example.com");
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    await processor.processBatch();

    const runs = await prisma.processingRun.findMany({
      where: { sourceId: source.id },
    });
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      sourceId: source.id,
      brainId,
      status: "PENDING",
      trigger: "SOURCE_SUBMITTED",
      requestedById: owner.id,
      attemptNumber: 1,
      startedAt: null,
      completedAt: null,
      failedAt: null,
      cancelledAt: null,
      errorCode: null,
      errorMessage: null,
      provider: null,
      model: null,
    });

    const audit = await prisma.auditRecord.findFirstOrThrow({
      where: {
        action: PROCESSING_RUN_CREATED_AUDIT_ACTION,
        resourceId: runs[0]?.id,
      },
    });
    expect(audit).toMatchObject({
      actorType: "SYSTEM",
      actorId: null,
      organizationId,
      brainId,
      resourceType: "processing-run",
      outcome: "SUCCESS",
      metadata: {
        sourceId: source.id,
        trigger: "SOURCE_SUBMITTED",
        attemptNumber: 1,
      },
    });
    expect(audit.metadata).not.toHaveProperty("content");
    expect(audit.metadata).not.toHaveProperty("title");
    expect(JSON.stringify(audit.metadata)).not.toContain("PostgreSQL");

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });
    expect(message.status).toBe("PROCESSED");

    const markers = await prisma.processedOutboxMessage.findMany({
      where: { messageId: message.id },
    });
    expect(markers).toHaveLength(1);
    expect(markers[0]?.handlerName).toBe(SOURCE_SUBMITTED_HANDLER_NAME);
  });

  it("registers the real SourceSubmitted handler and not a temporary ack handler", () => {
    const registered = registry.get(SOURCE_SUBMITTED_V1);
    expect(registered).toBe(handler);
    expect(registered).toBeInstanceOf(SourceSubmittedV1Handler);
    expect(registered?.constructor.name).not.toContain("Ack");
  });

  it("does not create duplicate runs or audits on duplicate delivery", async () => {
    const owner = await createUser("owner-duplicate-delivery@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    await processor.processBatch();

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });

    await handler.handle(toEnvelope(message));

    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(1);
    expect(
      await prisma.auditRecord.count({
        where: { action: PROCESSING_RUN_CREATED_AUDIT_ACTION },
      }),
    ).toBe(1);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: message.id },
      }),
    ).toBe(1);
  });

  it("remains idempotent under concurrent invocation of the same message", async () => {
    const owner = await createUser("owner-concurrent@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });
    const envelope = toEnvelope({ ...message, attempts: 1 });

    await Promise.all([handler.handle(envelope), handler.handle(envelope)]);

    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(1);
    expect(
      await prisma.auditRecord.count({
        where: { action: PROCESSING_RUN_CREATED_AUDIT_ACTION },
      }),
    ).toBe(1);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: message.id },
      }),
    ).toBe(1);
  });

  it("acknowledges a second SourceSubmitted business event without a second run or audit", async () => {
    const owner = await createUser("owner-duplicate-business@example.com");
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    await processor.processBatch();

    const { id: secondMessageId } = await outboxWriter.enqueue(prisma, {
      eventName: SOURCE_SUBMITTED_V1,
      aggregateType: "source",
      aggregateId: source.id,
      payload: {
        sourceId: source.id,
        brainId,
        organizationId,
        sourceType: "PLAIN_TEXT",
        submittedByUserId: owner.id,
      },
      occurredAt: new Date(),
    });

    const secondMessage = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: secondMessageId },
    });

    await handler.handle(toEnvelope({ ...secondMessage, attempts: 1 }));

    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(1);
    expect(
      await prisma.auditRecord.count({
        where: { action: PROCESSING_RUN_CREATED_AUDIT_ACTION },
      }),
    ).toBe(1);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: secondMessage.id },
      }),
    ).toBe(1);
  });

  it("follows retry behavior for malformed payloads", async () => {
    const owner = await createUser("owner-malformed@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });

    await prisma.outboxMessage.update({
      where: { id: message.id },
      data: { payload: { sourceId: "not-a-uuid" } },
    });

    await processor.processBatch();

    const updated = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: message.id },
    });
    expect(updated.status).toBe("PENDING");
    expect(updated.attempts).toBe(1);
    expect(updated.lastError).toMatch(/sourceId must be a valid UUID/i);
    expect(updated.availableAt.getTime()).toBeGreaterThan(Date.now());
    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(0);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: message.id },
      }),
    ).toBe(0);
  });

  it("follows retry behavior when Source is missing", async () => {
    const owner = await createUser("owner-missing-source@example.com");
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });

    await prisma.outboxMessage.delete({ where: { id: message.id } });
    await prisma.source.delete({ where: { id: source.id } });

    const { id: orphanMessageId } = await outboxWriter.enqueue(prisma, {
      eventName: SOURCE_SUBMITTED_V1,
      aggregateType: "source",
      aggregateId: source.id,
      payload: {
        sourceId: source.id,
        brainId,
        organizationId,
        sourceType: "PLAIN_TEXT",
        submittedByUserId: owner.id,
      },
      occurredAt: new Date(),
    });

    await processor.processBatch();

    const updated = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: orphanMessageId },
    });
    expect(updated.status).toBe("PENDING");
    expect(updated.attempts).toBe(1);
    expect(updated.lastError).toMatch(/Source not found/i);
    expect(await prisma.processingRun.count()).toBe(0);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: orphanMessageId },
      }),
    ).toBe(0);
  });

  it("follows retry behavior for mismatched brain, organization, and submitter", async () => {
    const owner = await createUser("owner-mismatch@example.com");
    const other = await createUser("other-mismatch@example.com");
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(owner.accessToken);
    const otherOrg = await createOrganizationWithCompanyBrain(other.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });

    await prisma.outboxMessage.update({
      where: { id: message.id },
      data: {
        payload: {
          sourceId: source.id,
          brainId: otherOrg.brainId,
          organizationId,
          sourceType: "PLAIN_TEXT",
          submittedByUserId: owner.id,
        },
        status: "PENDING",
        availableAt: new Date(0),
        lockedAt: null,
        lockedBy: null,
        attempts: 0,
        lastError: null,
      },
    });
    await processor.processBatch();
    let updated = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: message.id },
    });
    expect(updated.attempts).toBe(1);
    expect(updated.lastError).toMatch(/brainId does not match/i);

    await prisma.outboxMessage.update({
      where: { id: message.id },
      data: {
        payload: {
          sourceId: source.id,
          brainId,
          organizationId: otherOrg.organizationId,
          sourceType: "PLAIN_TEXT",
          submittedByUserId: owner.id,
        },
        status: "PENDING",
        availableAt: new Date(0),
        lockedAt: null,
        lockedBy: null,
        attempts: 0,
        lastError: null,
      },
    });
    await processor.processBatch();
    updated = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: message.id },
    });
    expect(updated.attempts).toBe(1);
    expect(updated.lastError).toMatch(/organizationId does not match/i);

    await prisma.outboxMessage.update({
      where: { id: message.id },
      data: {
        payload: {
          sourceId: source.id,
          brainId,
          organizationId,
          sourceType: "PLAIN_TEXT",
          submittedByUserId: other.id,
        },
        status: "PENDING",
        availableAt: new Date(0),
        lockedAt: null,
        lockedBy: null,
        attempts: 0,
        lastError: null,
      },
    });
    await processor.processBatch();
    updated = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: message.id },
    });
    expect(updated.attempts).toBe(1);
    expect(updated.lastError).toMatch(/submittedByUserId does not match/i);

    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(0);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: message.id },
      }),
    ).toBe(0);
  });

  it("does not process an archived Source", async () => {
    const owner = await createUser("owner-archived@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    await prisma.source.update({
      where: { id: source.id },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });

    await processor.processBatch();

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });
    expect(message.status).toBe("PENDING");
    expect(message.attempts).toBe(1);
    expect(message.lastError).toMatch(/not active/i);
    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(0);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: message.id },
      }),
    ).toBe(0);
  });

  it("commits neither marker nor audit when ProcessingRun creation fails", async () => {
    const owner = await createUser("owner-run-fail@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });

    const originalTransaction = prisma.$transaction.bind(prisma);
    const transactionSpy = jest
      .spyOn(prisma, "$transaction")
      .mockImplementation(((
        input: Parameters<PrismaService["$transaction"]>[0],
        options?: Parameters<PrismaService["$transaction"]>[1],
      ) => {
        if (typeof input === "function") {
          return originalTransaction(async (tx) => {
            Object.defineProperty(tx.processingRun, "create", {
              configurable: true,
              value: async () => {
                throw new Error("Forced processing run failure");
              },
            });
            return input(tx);
          }, options);
        }

        return originalTransaction(input as never, options);
      }) as typeof prisma.$transaction);

    await expect(handler.handle(toEnvelope(message))).rejects.toThrow(
      /Forced processing run failure/,
    );
    transactionSpy.mockRestore();

    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(0);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: message.id },
      }),
    ).toBe(0);
    expect(
      await prisma.auditRecord.count({
        where: { action: PROCESSING_RUN_CREATED_AUDIT_ACTION },
      }),
    ).toBe(0);
  });

  it("commits neither run nor marker when audit write fails", async () => {
    const owner = await createUser("owner-audit-fail@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: source.id, eventName: SOURCE_SUBMITTED_V1 },
    });

    const auditSpy = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced audit failure"));

    await expect(handler.handle(toEnvelope(message))).rejects.toThrow(
      /Forced audit failure/,
    );
    auditSpy.mockRestore();

    expect(
      await prisma.processingRun.count({ where: { sourceId: source.id } }),
    ).toBe(0);
    expect(
      await prisma.processedOutboxMessage.count({
        where: { messageId: message.id },
      }),
    ).toBe(0);
    expect(
      await prisma.auditRecord.count({
        where: { action: PROCESSING_RUN_CREATED_AUDIT_ACTION },
      }),
    ).toBe(0);
  });
});
