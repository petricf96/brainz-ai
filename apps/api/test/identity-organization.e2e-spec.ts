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

describe("Identity & Organization (e2e)", () => {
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

  it("registers a user successfully", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({
        email: "filip@example.com",
        password: "password-12345",
        displayName: "Filip Petrić",
      })
      .expect(201);

    expect(response.body.user).toMatchObject({
      email: "filip@example.com",
      displayName: "Filip Petrić",
    });
    expect(response.body.user.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(response.body.user.createdAt).toEqual(expect.any(String));
    expect(typeof response.body.accessToken).toBe("string");
    expect(response.body.accessToken.length).toBeGreaterThan(0);
    expect(typeof response.body.accessTokenExpiresAt).toBe("string");
    expect(response.body.user).not.toHaveProperty("password");

    const setCookie = response.headers["set-cookie"];
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    expect(cookies.some((cookie) => cookie?.startsWith("brainz_refresh_token="))).toBe(
      true,
    );
    expect(cookies.some((cookie) => cookie?.includes("HttpOnly"))).toBe(true);
  });

  it("normalizes email before persistence", async () => {
    await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({
        email: "  FILIP@Example.COM  ",
        password: "password-12345",
        displayName: "Filip Petrić",
      })
      .expect(201);

    const storedUser = await prisma.user.findFirst({
      where: { email: "filip@example.com" },
    });

    expect(storedUser).not.toBeNull();
    expect(storedUser?.email).toBe("filip@example.com");
  });

  it("rejects duplicate normalized email", async () => {
    await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({
        email: "filip@example.com",
        password: "password-12345",
        displayName: "Filip Petrić",
      })
      .expect(201);

    const response = await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({
        email: "  FILIP@Example.COM  ",
        password: "password-12345",
        displayName: "Another Name",
      })
      .expect(409);

    expect(response.body).toMatchObject({
      code: "EMAIL_ALREADY_REGISTERED",
      message: "A user with this email already exists",
    });

    const userCount = await prisma.user.count();
    expect(userCount).toBe(1);
  });

  it("rejects invalid email", async () => {
    await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({
        email: "not-an-email",
        password: "password-12345",
        displayName: "Filip Petrić",
      })
      .expect(400);
  });

  it("rejects a password that is too short", async () => {
    await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({
        email: "short-password@example.com",
        password: "short1",
        displayName: "Filip Petrić",
      })
      .expect(400);

    expect(await prisma.user.count()).toBe(0);
  });

  it("rejects unknown request fields for registration", async () => {
    await request(app.getHttpServer())
      .post("/api/auth/register")
      .send({
        email: "filip@example.com",
        password: "password-12345",
        displayName: "Filip Petrić",
        actorUserId: "00000000-0000-4000-8000-000000000000",
      })
      .expect(400);
  });

  it("creates an organization with exactly one OWNER membership for the authenticated user", async () => {
    const owner = await registerUser(app, { email: "owner@example.com" });

    const response = await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(owner.accessToken))
      .send({ name: "BRAINZ" })
      .expect(201);

    expect(response.body).toEqual({
      id: expect.any(String),
      name: "BRAINZ",
      status: "ACTIVE",
      owner: {
        userId: owner.user.id,
        role: "OWNER",
      },
      createdAt: expect.any(String),
    });

    const memberships = await prisma.organizationMembership.findMany({
      where: { organizationId: response.body.id },
    });

    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.role).toBe("OWNER");
  });

  it("rejects organization creation without authentication", async () => {
    const orgCountBefore = await prisma.organization.count();

    const response = await request(app.getHttpServer())
      .post("/api/organizations")
      .send({ name: "BRAINZ" })
      .expect(401);

    expect(response.body).toMatchObject({
      code: "AUTHENTICATION_REQUIRED",
    });

    const orgCountAfter = await prisma.organization.count();
    expect(orgCountAfter).toBe(orgCountBefore);
  });

  it("rejects organization creation with an invalid or expired bearer token", async () => {
    await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer("not-a-real-token"))
      .send({ name: "BRAINZ" })
      .expect(401);
  });

  it("rejects legacy ownerUserId and unknown fields on organization creation", async () => {
    const owner = await registerUser(app, { email: "owner-legacy@example.com" });

    await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(owner.accessToken))
      .send({
        name: "BRAINZ",
        ownerUserId: "00000000-0000-4000-8000-000000000000",
      })
      .expect(400);

    expect(await prisma.organization.count()).toBe(0);
  });

  it("does not leave an orphan organization when a transaction fails", async () => {
    const user = await prisma.user.create({
      data: {
        email: "rollback@example.com",
        displayName: "Rollback User",
      },
    });

    const orgCountBefore = await prisma.organization.count();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.organization.create({
          data: {
            name: "Rollback Test",
            status: "ACTIVE",
          },
        });

        await tx.organizationMembership.create({
          data: {
            organizationId: "00000000-0000-0000-0000-000000000000",
            userId: user.id,
            role: "OWNER",
          },
        });
      }),
    ).rejects.toThrow();

    const orgCountAfter = await prisma.organization.count();
    expect(orgCountAfter).toBe(orgCountBefore);
  });
});
