import type { INestApplication } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import { OutboxProcessor } from "../src/infrastructure/outbox/processing/outbox.processor";
import { OutboxWriter } from "../src/infrastructure/outbox/persistence/outbox.writer";
import { OrganizationCreatedV1Handler } from "../src/modules/brain-management/integration/organization-created-v1.handler";
import { ORGANIZATION_CREATED_V1 } from "../src/integration-events/identity-organization/organization-created.v1";
import {
  bearer,
  createTestApp,
  registerUser,
  resetDatabase,
} from "./test-utils";

describe("OrganizationCreated.v1 integration (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let processor: OutboxProcessor;
  let handler: OrganizationCreatedV1Handler;
  let outboxWriter: OutboxWriter;

  beforeAll(async () => {
    ({ app, moduleFixture } = await createTestApp());

    prisma = moduleFixture.get(PrismaService);
    processor = moduleFixture.get(OutboxProcessor);
    handler = moduleFixture.get(OrganizationCreatedV1Handler);
    outboxWriter = moduleFixture.get(OutboxWriter);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await app.close();
  });

  async function createOwner() {
    const session = await registerUser(app, {
      email: `owner-${Date.now()}-${Math.random()}@example.com`,
      displayName: "Owner User",
    });

    return { id: session.user.id, accessToken: session.accessToken };
  }

  async function createOrganization(
    ownerAccessToken: string,
    name = "BRAINZ",
  ) {
    const response = await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(ownerAccessToken))
      .send({ name })
      .expect(201);

    return response.body as {
      id: string;
      name: string;
      status: string;
      owner: { userId: string; role: string };
      createdAt: string;
    };
  }

  it("writes one OrganizationCreated.v1 outbox message with the organization", async () => {
    const owner = await createOwner();
    const organization = await createOrganization(owner.accessToken, "Acme Corp");

    const messages = await prisma.outboxMessage.findMany({
      where: { eventName: ORGANIZATION_CREATED_V1 },
    });

    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      status: "PENDING",
      aggregateType: "organization",
      aggregateId: organization.id,
    });
    expect(messages[0]?.payload).toEqual({
      organizationId: organization.id,
      ownerUserId: owner.id,
      organizationName: "Acme Corp",
    });

    expect(organization).toEqual({
      id: organization.id,
      name: "Acme Corp",
      status: "ACTIVE",
      owner: {
        userId: owner.id,
        role: "OWNER",
      },
      createdAt: organization.createdAt,
    });

    const memberships = await prisma.organizationMembership.findMany({
      where: { organizationId: organization.id },
    });
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.role).toBe("OWNER");

    expect(await prisma.brain.count()).toBe(0);
  });

  it("rolls back organization and membership when outbox enqueue fails", async () => {
    const owner = await createOwner();
    const enqueueSpy = jest
      .spyOn(outboxWriter, "enqueue")
      .mockRejectedValueOnce(new Error("Forced enqueue failure"));

    await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(owner.accessToken))
      .send({ name: "Rollback Org" })
      .expect(500);

    enqueueSpy.mockRestore();

    expect(await prisma.organization.count()).toBe(0);
    expect(await prisma.organizationMembership.count()).toBe(0);
    expect(await prisma.outboxMessage.count()).toBe(0);
  });

  it("creates one Company Brain after controlled outbox processing", async () => {
    const owner = await createOwner();
    const organization = await createOrganization(owner.accessToken);

    expect(await prisma.brain.count()).toBe(0);

    await processor.processBatch();

    const brains = await prisma.brain.findMany({
      where: { organizationId: organization.id },
    });

    expect(brains).toHaveLength(1);
    expect(brains[0]).toMatchObject({
      name: "Company Brain",
      status: "ACTIVE",
      organizationId: organization.id,
    });

    expect(
      await prisma.brainMembership.count({
        where: { brainId: brains[0]?.id },
      }),
    ).toBe(0);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: organization.id },
    });
    expect(message.status).toBe("PROCESSED");

    const markers = await prisma.processedOutboxMessage.findMany({
      where: { messageId: message.id },
    });
    expect(markers).toHaveLength(1);
    expect(markers[0]?.handlerName).toBe(
      "brain-management.organization-created-v1",
    );
  });

  it("does not create another Brain when the same message is processed again", async () => {
    const owner = await createOwner();
    const organization = await createOrganization(owner.accessToken);

    await processor.processBatch();

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: organization.id },
    });

    await handler.handle({
      id: message.id,
      eventName: message.eventName,
      aggregateType: message.aggregateType,
      aggregateId: message.aggregateId,
      payload: message.payload,
      occurredAt: message.occurredAt,
      attempts: message.attempts,
    });

    expect(
      await prisma.brain.count({
        where: { organizationId: organization.id },
      }),
    ).toBe(1);
    expect(await prisma.processedOutboxMessage.count()).toBe(1);
  });

  it("does not create duplicate Company Brains under concurrent handler invocation", async () => {
    const owner = await createOwner();
    const organization = await createOrganization(owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: organization.id },
    });

    const envelope = {
      id: message.id,
      eventName: message.eventName,
      aggregateType: message.aggregateType,
      aggregateId: message.aggregateId,
      payload: message.payload,
      occurredAt: message.occurredAt,
      attempts: 1,
    };

    await Promise.all([handler.handle(envelope), handler.handle(envelope)]);

    expect(
      await prisma.brain.count({
        where: { organizationId: organization.id },
      }),
    ).toBe(1);
    expect(await prisma.processedOutboxMessage.count()).toBe(1);
  });

  it("fails malformed payloads and follows retry behavior", async () => {
    const owner = await createOwner();
    const organization = await createOrganization(owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: organization.id },
    });

    await prisma.outboxMessage.update({
      where: { id: message.id },
      data: {
        payload: { organizationId: "not-a-uuid" },
      },
    });

    await processor.processBatch();

    const updated = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: message.id },
    });

    expect(updated.status).toBe("PENDING");
    expect(updated.attempts).toBe(1);
    expect(updated.lastError).toMatch(/organizationId must be a valid UUID/i);
    expect(updated.availableAt.getTime()).toBeGreaterThan(Date.now());
    expect(await prisma.brain.count()).toBe(0);
    expect(await prisma.processedOutboxMessage.count()).toBe(0);
  });

  it("does not commit the idempotency marker when Brain creation fails", async () => {
    const owner = await createOwner();
    const organization = await createOrganization(owner.accessToken);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: organization.id },
    });

    await prisma.outboxMessage.update({
      where: { id: message.id },
      data: {
        payload: {
          organizationId: "00000000-0000-4000-8000-000000000000",
          ownerUserId: owner.id,
          organizationName: organization.name,
        },
      },
    });

    await expect(
      handler.handle({
        id: message.id,
        eventName: message.eventName,
        aggregateType: message.aggregateType,
        aggregateId: message.aggregateId,
        payload: {
          organizationId: "00000000-0000-4000-8000-000000000000",
          ownerUserId: owner.id,
          organizationName: organization.name,
        },
        occurredAt: message.occurredAt,
        attempts: 1,
      }),
    ).rejects.toThrow();

    expect(await prisma.processedOutboxMessage.count()).toBe(0);
    expect(await prisma.brain.count()).toBe(0);
  });

  it("keeps organization creation and outbox enqueue in one transaction", async () => {
    const owner = await createOwner();

    const beforeOrgs = await prisma.organization.count();
    const beforeMessages = await prisma.outboxMessage.count();

    const organization = await createOrganization(owner.accessToken);

    expect(await prisma.organization.count()).toBe(beforeOrgs + 1);
    expect(await prisma.outboxMessage.count()).toBe(beforeMessages + 1);

    const message = await prisma.outboxMessage.findFirstOrThrow({
      where: { aggregateId: organization.id },
    });
    expect(message.status).toBe("PENDING");
  });
});
