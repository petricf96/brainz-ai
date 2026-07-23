import type { INestApplication } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import { OutboxProcessor } from "../src/infrastructure/outbox/processing/outbox.processor";
import { OutboxWriter } from "../src/infrastructure/outbox/persistence/outbox.writer";
import { SOURCE_SUBMITTED_AUDIT_ACTION } from "../src/modules/audit/application/audit-actions";
import { AuditWriter } from "../src/modules/audit/application/audit-writer";
import { SOURCE_SUBMITTED_V1 } from "../src/integration-events/knowledge/source-submitted.v1";
import { MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH } from "../src/modules/knowledge/application/submit-plain-text-source/submit-plain-text-source.rules";
import {
  bearer,
  createTestApp,
  registerUser,
  resetDatabase,
} from "./test-utils";

describe("Knowledge Sources (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let processor: OutboxProcessor;
  let auditWriter: AuditWriter;
  let outboxWriter: OutboxWriter;

  beforeAll(async () => {
    ({ app, moduleFixture } = await createTestApp());

    prisma = moduleFixture.get(PrismaService);
    processor = moduleFixture.get(OutboxProcessor);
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
      .send({ name: "Knowledge Org" })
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

  function submitSource(
    brainId: string,
    actorAccessToken: string,
    body: Record<string, unknown> = {},
  ) {
    return request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(actorAccessToken))
      .send({
        content: "We decided to use PostgreSQL for the MVP.",
        ...body,
      });
  }

  it("allows organization OWNER to submit a Source", async () => {
    const owner = await createUser("owner-source@example.com");
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(owner.accessToken);

    const response = await submitSource(brainId, owner.accessToken, {
      title: "Database decision",
    }).expect(201);

    expect(response.body).toMatchObject({
      brainId,
      type: "PLAIN_TEXT",
      status: "ACTIVE",
      title: "Database decision",
      content: "We decided to use PostgreSQL for the MVP.",
      submittedById: owner.id,
    });

    const audit = await prisma.auditRecord.findFirstOrThrow({
      where: {
        action: SOURCE_SUBMITTED_AUDIT_ACTION,
        resourceId: response.body.id,
      },
    });
    expect(audit).toMatchObject({
      actorType: "USER",
      actorId: owner.id,
      organizationId,
      brainId,
      resourceType: "source",
      outcome: "SUCCESS",
      metadata: {
        sourceType: "PLAIN_TEXT",
        hasTitle: true,
        contentLength: response.body.content.length,
      },
    });

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: {
        eventName: SOURCE_SUBMITTED_V1,
        aggregateId: response.body.id,
      },
    });
    expect(message.payload).toEqual({
      sourceId: response.body.id,
      brainId,
      organizationId,
      sourceType: "PLAIN_TEXT",
      submittedByUserId: owner.id,
    });
    expect(JSON.stringify(message.payload)).not.toContain("PostgreSQL");
  });

  it("allows Brain ADMIN and EDITOR to submit", async () => {
    const owner = await createUser("owner-roles@example.com");
    const admin = await createUser("brain-admin@example.com");
    const editor = await createUser("brain-editor@example.com");
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(owner.accessToken);

    await prisma.organizationMembership.createMany({
      data: [
        { organizationId, userId: admin.id, role: "ADMIN" },
        { organizationId, userId: editor.id, role: "EDITOR" },
      ],
    });
    await prisma.brainMembership.createMany({
      data: [
        { brainId, userId: admin.id, role: "ADMIN" },
        { brainId, userId: editor.id, role: "EDITOR" },
      ],
    });

    await submitSource(brainId, admin.accessToken, { title: "Admin note" }).expect(201);
    await submitSource(brainId, editor.accessToken, { title: "Editor note" }).expect(
      201,
    );
  });

  it("forbids Brain VIEWER, org ADMIN without brain membership, and non-members", async () => {
    const owner = await createUser("owner-forbid@example.com");
    const viewer = await createUser("brain-viewer@example.com");
    const orgAdmin = await createUser("org-admin@example.com");
    const outsider = await createUser("outsider@example.com");
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(owner.accessToken);

    await prisma.organizationMembership.createMany({
      data: [
        { organizationId, userId: viewer.id, role: "VIEWER" },
        { organizationId, userId: orgAdmin.id, role: "ADMIN" },
      ],
    });
    await prisma.brainMembership.create({
      data: { brainId, userId: viewer.id, role: "VIEWER" },
    });

    await submitSource(brainId, viewer.accessToken).expect(403);
    await submitSource(brainId, orgAdmin.accessToken).expect(403);
    await submitSource(brainId, outsider.accessToken).expect(403);
    expect(await prisma.source.count()).toBe(0);
  });

  it("returns not found for missing Brain and conflict for archived Brain", async () => {
    const owner = await createUser("owner-missing@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);

    await submitSource("00000000-0000-4000-8000-000000000000", owner.accessToken).expect(
      404,
    );

    await prisma.brain.update({
      where: { id: brainId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });

    await submitSource(brainId, owner.accessToken).expect(409);
  });

  it("trims content and normalizes whitespace-only title to null", async () => {
    const owner = await createUser("owner-normalize@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);

    const response = await submitSource(brainId, owner.accessToken, {
      title: "   ",
      content: "  trimmed content  ",
    }).expect(201);

    expect(response.body.title).toBeNull();
    expect(response.body.content).toBe("trimmed content");

    const source = await prisma.source.findUniqueOrThrow({
      where: { id: response.body.id },
    });
    expect(source.title).toBeNull();
    expect(source.content).toBe("trimmed content");
  });

  it("rejects empty content, overlong content, and unknown fields", async () => {
    const owner = await createUser("owner-validation@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);

    await submitSource(brainId, owner.accessToken, { content: "   " }).expect(400);
    await submitSource(brainId, owner.accessToken, {
      content: "x".repeat(MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH + 1),
    }).expect(400);
    await submitSource(brainId, owner.accessToken, {
      content: "valid",
      extra: true,
    }).expect(400);
    await submitSource(brainId, owner.accessToken, {
      content: "valid",
      actorUserId: owner.id,
    }).expect(400);
  });

  it("rejects Source submission without authentication", async () => {
    const owner = await createUser("owner-unauth@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);

    await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .send({ content: "We decided to use PostgreSQL for the MVP." })
      .expect(401);

    expect(await prisma.source.count()).toBe(0);
  });

  it("keeps Source, audit and outbox writes atomic", async () => {
    const owner = await createUser("owner-atomic@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(owner.accessToken);

    const auditSpy = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced audit failure"));

    await submitSource(brainId, owner.accessToken).expect(500);
    auditSpy.mockRestore();

    expect(await prisma.source.count({ where: { brainId } })).toBe(0);
    expect(
      await prisma.outboxMessage.count({
        where: { eventName: SOURCE_SUBMITTED_V1 },
      }),
    ).toBe(0);
    expect(
      await prisma.auditRecord.count({
        where: { action: SOURCE_SUBMITTED_AUDIT_ACTION },
      }),
    ).toBe(0);

    const outboxSpy = jest
      .spyOn(outboxWriter, "enqueue")
      .mockRejectedValueOnce(new Error("Forced outbox failure"));

    await submitSource(brainId, owner.accessToken).expect(500);
    outboxSpy.mockRestore();

    expect(await prisma.source.count({ where: { brainId } })).toBe(0);
    expect(
      await prisma.auditRecord.count({
        where: { action: SOURCE_SUBMITTED_AUDIT_ACTION },
      }),
    ).toBe(0);
    expect(
      await prisma.outboxMessage.count({
        where: { eventName: SOURCE_SUBMITTED_V1 },
      }),
    ).toBe(0);

    await submitSource(brainId, owner.accessToken, { title: "Ok" }).expect(201);
    expect(await prisma.source.count({ where: { brainId } })).toBe(1);
    expect(
      await prisma.auditRecord.count({
        where: { action: SOURCE_SUBMITTED_AUDIT_ACTION },
      }),
    ).toBe(1);
    expect(
      await prisma.outboxMessage.count({
        where: { eventName: SOURCE_SUBMITTED_V1 },
      }),
    ).toBe(1);
  });
});
