import type { INestApplication } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import {
  bearer,
  createTestApp,
  registerUser,
  resetDatabase,
} from "./test-utils";

describe("Brain Management (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, moduleFixture } = await createTestApp());
    prisma = moduleFixture.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await app.close();
  });

  async function createUser(email: string, displayName: string) {
    const session = await registerUser(app, { email, displayName });
    return { id: session.user.id, accessToken: session.accessToken };
  }

  async function createOrganization(name: string, ownerAccessToken: string) {
    const response = await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(ownerAccessToken))
      .send({ name })
      .expect(201);

    return response.body as { id: string };
  }

  async function addOrganizationMember(
    organizationId: string,
    userId: string,
    role: "ADMIN" | "EDITOR" | "VIEWER",
  ) {
    await prisma.organizationMembership.create({
      data: {
        organizationId,
        userId,
        role,
      },
    });
  }

  function createBrain(
    accessToken: string,
    body: Record<string, unknown>,
  ) {
    return request(app.getHttpServer())
      .post("/api/brains")
      .set(bearer(accessToken))
      .send(body);
  }

  it("allows an organization OWNER to create a Brain", async () => {
    const owner = await createUser("owner@example.com", "Owner");
    const organization = await createOrganization("BRAINZ", owner.accessToken);

    const response = await createBrain(owner.accessToken, {
      organizationId: organization.id,
      name: "Backend Brain",
    }).expect(201);

    expect(response.body).toEqual({
      id: expect.any(String),
      organizationId: organization.id,
      name: "Backend Brain",
      status: "ACTIVE",
      membership: {
        userId: owner.id,
        role: "ADMIN",
      },
      createdAt: expect.any(String),
    });
  });

  it("allows an organization ADMIN to create a Brain", async () => {
    const owner = await createUser("owner-admin@example.com", "Owner");
    const admin = await createUser("admin@example.com", "Admin");
    const organization = await createOrganization("BRAINZ", owner.accessToken);
    await addOrganizationMember(organization.id, admin.id, "ADMIN");

    const response = await createBrain(admin.accessToken, {
      organizationId: organization.id,
      name: "Admin Brain",
    }).expect(201);

    expect(response.body.status).toBe("ACTIVE");
    expect(response.body.membership).toEqual({
      userId: admin.id,
      role: "ADMIN",
    });
  });

  it("creates a Brain with ACTIVE status", async () => {
    const owner = await createUser("status@example.com", "Owner");
    const organization = await createOrganization("BRAINZ", owner.accessToken);

    const response = await createBrain(owner.accessToken, {
      organizationId: organization.id,
      name: "Status Brain",
    }).expect(201);

    expect(response.body.status).toBe("ACTIVE");

    const brain = await prisma.brain.findUnique({
      where: { id: response.body.id },
    });
    expect(brain?.status).toBe("ACTIVE");
  });

  it("gives the creator exactly one Brain ADMIN membership", async () => {
    const owner = await createUser("membership@example.com", "Owner");
    const organization = await createOrganization("BRAINZ", owner.accessToken);

    const response = await createBrain(owner.accessToken, {
      organizationId: organization.id,
      name: "Membership Brain",
    }).expect(201);

    const memberships = await prisma.brainMembership.findMany({
      where: { brainId: response.body.id },
    });

    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.userId).toBe(owner.id);
    expect(memberships[0]?.role).toBe("ADMIN");
  });

  it("forbids an organization EDITOR from creating a Brain", async () => {
    const owner = await createUser("owner-editor@example.com", "Owner");
    const editor = await createUser("editor@example.com", "Editor");
    const organization = await createOrganization("BRAINZ", owner.accessToken);
    await addOrganizationMember(organization.id, editor.id, "EDITOR");

    const brainCountBefore = await prisma.brain.count();

    await createBrain(editor.accessToken, {
      organizationId: organization.id,
      name: "Editor Brain",
    }).expect(403);

    expect(await prisma.brain.count()).toBe(brainCountBefore);
  });

  it("forbids an organization VIEWER from creating a Brain", async () => {
    const owner = await createUser("owner-viewer@example.com", "Owner");
    const viewer = await createUser("viewer@example.com", "Viewer");
    const organization = await createOrganization("BRAINZ", owner.accessToken);
    await addOrganizationMember(organization.id, viewer.id, "VIEWER");

    const brainCountBefore = await prisma.brain.count();

    await createBrain(viewer.accessToken, {
      organizationId: organization.id,
      name: "Viewer Brain",
    }).expect(403);

    expect(await prisma.brain.count()).toBe(brainCountBefore);
  });

  it("forbids a non-member from creating a Brain", async () => {
    const owner = await createUser("owner-nonmember@example.com", "Owner");
    const outsider = await createUser("outsider@example.com", "Outsider");
    const organization = await createOrganization("BRAINZ", owner.accessToken);

    const brainCountBefore = await prisma.brain.count();

    await createBrain(outsider.accessToken, {
      organizationId: organization.id,
      name: "Outsider Brain",
    }).expect(403);

    expect(await prisma.brain.count()).toBe(brainCountBefore);
  });

  it("rejects Brain creation without authentication", async () => {
    const owner = await createUser("unauth@example.com", "Owner");
    const organization = await createOrganization("BRAINZ", owner.accessToken);

    const brainCountBefore = await prisma.brain.count();

    await request(app.getHttpServer())
      .post("/api/brains")
      .send({
        organizationId: organization.id,
        name: "Unauthenticated Brain",
      })
      .expect(401);

    expect(await prisma.brain.count()).toBe(brainCountBefore);
  });

  it("returns not found when the organization is missing", async () => {
    const user = await createUser("missing-org@example.com", "User");

    const response = await createBrain(user.accessToken, {
      organizationId: "00000000-0000-4000-8000-000000000000",
      name: "Missing Org Brain",
    }).expect(404);

    expect(response.body.message).toBe("Organization not found");
  });

  it("rejects Brain creation for an archived organization", async () => {
    const owner = await createUser("archived@example.com", "Owner");
    const organization = await createOrganization("BRAINZ", owner.accessToken);

    await prisma.organization.update({
      where: { id: organization.id },
      data: {
        status: "ARCHIVED",
        archivedAt: new Date(),
      },
    });

    const brainCountBefore = await prisma.brain.count();

    const response = await createBrain(owner.accessToken, {
      organizationId: organization.id,
      name: "Archived Org Brain",
    }).expect(409);

    expect(response.body.message).toBe(
      "Cannot create a brain for an archived organization",
    );
    expect(await prisma.brain.count()).toBe(brainCountBefore);
  });

  it("rejects unknown request properties, including legacy actorUserId", async () => {
    const owner = await createUser("unknown-fields@example.com", "Owner");
    const organization = await createOrganization("BRAINZ", owner.accessToken);

    await createBrain(owner.accessToken, {
      organizationId: organization.id,
      name: "Backend Brain",
      status: "ACTIVE",
    }).expect(400);

    await createBrain(owner.accessToken, {
      organizationId: organization.id,
      name: "Backend Brain",
      actorUserId: owner.id,
    }).expect(400);
  });

  it("does not leave an orphan Brain when a transaction fails", async () => {
    const owner = await createUser("rollback@example.com", "Owner");
    const organization = await createOrganization("BRAINZ", owner.accessToken);
    const brainCountBefore = await prisma.brain.count();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.brain.create({
          data: {
            organizationId: organization.id,
            name: "Rollback Brain",
            status: "ACTIVE",
          },
        });

        await tx.brainMembership.create({
          data: {
            brainId: "00000000-0000-0000-0000-000000000000",
            userId: owner.id,
            role: "ADMIN",
          },
        });
      }),
    ).rejects.toThrow();

    expect(await prisma.brain.count()).toBe(brainCountBefore);
  });
});
