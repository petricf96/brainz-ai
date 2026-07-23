import type { INestApplication } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import { OutboxProcessor } from "../src/infrastructure/outbox/processing/outbox.processor";
import { OutboxWriter } from "../src/infrastructure/outbox/persistence/outbox.writer";
import { ORGANIZATION_CREATED_AUDIT_ACTION } from "../src/modules/audit/application/audit-actions";
import { AuditWriter } from "../src/modules/audit/application/audit-writer";
import { ORGANIZATION_CREATED_V1 } from "../src/integration-events/identity-organization/organization-created.v1";
import {
  bearer,
  createTestApp,
  registerUser,
  resetDatabase,
} from "./test-utils";

describe("Audit foundation (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let auditWriter: AuditWriter;
  let outboxWriter: OutboxWriter;
  let processor: OutboxProcessor;

  const userId = "11111111-1111-4111-8111-111111111111";
  const organizationId = "22222222-2222-4222-8222-222222222222";

  beforeAll(async () => {
    ({ app, moduleFixture } = await createTestApp());

    prisma = moduleFixture.get(PrismaService);
    auditWriter = moduleFixture.get(AuditWriter);
    outboxWriter = moduleFixture.get(OutboxWriter);
    processor = moduleFixture.get(OutboxProcessor);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await app.close();
  });

  it("stores a USER success audit record", async () => {
    const result = await prisma.$transaction(async (tx) =>
      auditWriter.write(tx, {
        action: ORGANIZATION_CREATED_AUDIT_ACTION,
        actor: { type: "USER", id: userId },
        scope: { organizationId },
        resource: { type: "organization", id: organizationId },
        outcome: "SUCCESS",
        metadata: { organizationName: "BRAINZ" },
      }),
    );

    const record = await prisma.auditRecord.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(record).toMatchObject({
      action: ORGANIZATION_CREATED_AUDIT_ACTION,
      actorType: "USER",
      actorId: userId,
      organizationId,
      brainId: null,
      resourceType: "organization",
      resourceId: organizationId,
      outcome: "SUCCESS",
      metadata: { organizationName: "BRAINZ" },
    });
  });

  it("stores a SYSTEM audit record without actor ID", async () => {
    const result = await prisma.$transaction(async (tx) =>
      auditWriter.write(tx, {
        action: "system.maintenance",
        actor: { type: "SYSTEM" },
        resource: { type: "system" },
        outcome: "SUCCESS",
      }),
    );

    const record = await prisma.auditRecord.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(record.actorType).toBe("SYSTEM");
    expect(record.actorId).toBeNull();
  });

  it("rejects a USER actor without ID", async () => {
    await expect(
      prisma.$transaction(async (tx) =>
        auditWriter.write(tx, {
          action: ORGANIZATION_CREATED_AUDIT_ACTION,
          actor: { type: "USER" },
          resource: { type: "organization" },
          outcome: "SUCCESS",
        }),
      ),
    ).rejects.toThrow(/USER actors require an actor ID/);
  });

  it("rejects invalid UUID input", async () => {
    await expect(
      prisma.$transaction(async (tx) =>
        auditWriter.write(tx, {
          action: ORGANIZATION_CREATED_AUDIT_ACTION,
          actor: { type: "USER", id: "not-a-uuid" },
          resource: { type: "organization" },
          outcome: "SUCCESS",
        }),
      ),
    ).rejects.toThrow(/actor.id must be a valid UUID/);
  });

  it("rejects invalid or overlong action", async () => {
    await expect(
      prisma.$transaction(async (tx) =>
        auditWriter.write(tx, {
          action: "   ",
          actor: { type: "SYSTEM" },
          resource: { type: "organization" },
          outcome: "SUCCESS",
        }),
      ),
    ).rejects.toThrow(/action must be a non-empty string/);

    await expect(
      prisma.$transaction(async (tx) =>
        auditWriter.write(tx, {
          action: "a".repeat(161),
          actor: { type: "SYSTEM" },
          resource: { type: "organization" },
          outcome: "SUCCESS",
        }),
      ),
    ).rejects.toThrow(/action must be at most 160 characters/);
  });

  it("rejects invalid or overlong resource type", async () => {
    await expect(
      prisma.$transaction(async (tx) =>
        auditWriter.write(tx, {
          action: ORGANIZATION_CREATED_AUDIT_ACTION,
          actor: { type: "SYSTEM" },
          resource: { type: "" },
          outcome: "SUCCESS",
        }),
      ),
    ).rejects.toThrow(/resource.type must be a non-empty string/);

    await expect(
      prisma.$transaction(async (tx) =>
        auditWriter.write(tx, {
          action: ORGANIZATION_CREATED_AUDIT_ACTION,
          actor: { type: "SYSTEM" },
          resource: { type: "r".repeat(121) },
          outcome: "SUCCESS",
        }),
      ),
    ).rejects.toThrow(/resource.type must be at most 120 characters/);
  });

  it("stores metadata as JSONB", async () => {
    const result = await prisma.$transaction(async (tx) =>
      auditWriter.write(tx, {
        action: ORGANIZATION_CREATED_AUDIT_ACTION,
        actor: { type: "USER", id: userId },
        resource: { type: "organization", id: organizationId },
        outcome: "SUCCESS",
        metadata: { organizationName: "Acme" },
      }),
    );

    const rows = await prisma.$queryRaw<
      Array<{ payload_type: string; metadata: unknown }>
    >`
      SELECT jsonb_typeof(metadata) AS payload_type, metadata
      FROM audit_records
      WHERE id = ${result.id}::uuid
    `;

    expect(rows[0]?.payload_type).toBe("object");
    expect(rows[0]?.metadata).toEqual({ organizationName: "Acme" });
  });

  it("creates exactly one matching audit record on successful organization creation", async () => {
    const owner = await registerUser(app, {
      email: "audit-owner@example.com",
      displayName: "Audit Owner",
    });

    const organization = await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(owner.accessToken))
      .send({ name: "  Audit Org  " })
      .expect(201);

    const records = await prisma.auditRecord.findMany({
      where: {
        action: ORGANIZATION_CREATED_AUDIT_ACTION,
        resourceId: organization.body.id,
      },
    });

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      actorType: "USER",
      actorId: owner.user.id,
      organizationId: organization.body.id,
      brainId: null,
      resourceType: "organization",
      resourceId: organization.body.id,
      outcome: "SUCCESS",
      metadata: { organizationName: "Audit Org" },
    });

    expect(await prisma.outboxMessage.count({
      where: {
        eventName: ORGANIZATION_CREATED_V1,
        aggregateId: organization.body.id,
      },
    })).toBe(1);

    await processor.processBatch();

    const brains = await prisma.brain.findMany({
      where: { organizationId: organization.body.id },
    });
    expect(brains).toHaveLength(1);
    expect(brains[0]?.name).toBe("Company Brain");
  });

  it("rolls back organization, membership and outbox when audit write fails", async () => {
    const owner = await registerUser(app, {
      email: "audit-fail@example.com",
      displayName: "Audit Fail",
    });
    const auditCountBefore = await prisma.auditRecord.count();

    const writeSpy = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced audit failure"));

    await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(owner.accessToken))
      .send({ name: "Rollback Audit Org" })
      .expect(500);

    writeSpy.mockRestore();

    expect(await prisma.organization.count()).toBe(0);
    expect(await prisma.organizationMembership.count()).toBe(0);
    expect(await prisma.outboxMessage.count()).toBe(0);
    expect(await prisma.auditRecord.count()).toBe(auditCountBefore);
  });

  it("rolls back organization, membership and audit when outbox enqueue fails", async () => {
    const owner = await registerUser(app, {
      email: "outbox-fail-audit@example.com",
      displayName: "Outbox Fail",
    });
    const auditCountBefore = await prisma.auditRecord.count();

    const enqueueSpy = jest
      .spyOn(outboxWriter, "enqueue")
      .mockRejectedValueOnce(new Error("Forced outbox failure"));

    await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(owner.accessToken))
      .send({ name: "Rollback Outbox Org" })
      .expect(500);

    enqueueSpy.mockRestore();

    expect(await prisma.organization.count()).toBe(0);
    expect(await prisma.organizationMembership.count()).toBe(0);
    expect(await prisma.outboxMessage.count()).toBe(0);
    expect(await prisma.auditRecord.count()).toBe(auditCountBefore);
  });
});
