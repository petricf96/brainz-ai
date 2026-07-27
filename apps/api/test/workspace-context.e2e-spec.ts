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

describe("Workspace Context Read Models (e2e)", () => {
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

    return response.body as { id: string; name: string };
  }

  async function createBrain(
    accessToken: string,
    organizationId: string,
    name: string,
  ) {
    const response = await request(app.getHttpServer())
      .post("/api/brains")
      .set(bearer(accessToken))
      .send({ organizationId, name })
      .expect(201);

    return response.body as { id: string; name: string };
  }

  async function addOrganizationMember(
    organizationId: string,
    userId: string,
    role: "ADMIN" | "EDITOR" | "VIEWER",
  ) {
    await prisma.organizationMembership.create({
      data: { organizationId, userId, role },
    });
  }

  async function addBrainMember(
    brainId: string,
    userId: string,
    role: "ADMIN" | "EDITOR" | "VIEWER",
  ) {
    await prisma.brainMembership.create({
      data: { brainId, userId, role },
    });
  }

  describe("GET /api/organizations", () => {
    it("rejects unauthenticated requests", async () => {
      await request(app.getHttpServer()).get("/api/organizations").expect(401);
    });

    it("returns an empty list when the user has no memberships", async () => {
      const user = await createUser("lonely@example.com", "Lonely");

      const response = await request(app.getHttpServer())
        .get("/api/organizations")
        .set(bearer(user.accessToken))
        .expect(200);

      expect(response.body).toEqual({ items: [] });
    });

    it("returns only organizations with membership and correct roles", async () => {
      const owner = await createUser("owner@example.com", "Owner");
      const outsider = await createUser("outsider@example.com", "Outsider");
      const member = await createUser("member@example.com", "Member");

      const owned = await createOrganization("Alpha Org", owner.accessToken);
      const other = await createOrganization("Beta Org", outsider.accessToken);
      await addOrganizationMember(other.id, member.id, "EDITOR");

      const ownerResponse = await request(app.getHttpServer())
        .get("/api/organizations")
        .set(bearer(owner.accessToken))
        .expect(200);

      expect(ownerResponse.body.items).toHaveLength(1);
      expect(ownerResponse.body.items[0]).toMatchObject({
        id: owned.id,
        name: "Alpha Org",
        status: "ACTIVE",
        membershipRole: "OWNER",
      });
      expect(ownerResponse.body.items[0].createdAt).toEqual(
        expect.any(String),
      );
      expect(ownerResponse.body.items[0].updatedAt).toEqual(
        expect.any(String),
      );

      const memberResponse = await request(app.getHttpServer())
        .get("/api/organizations")
        .set(bearer(member.accessToken))
        .expect(200);

      expect(memberResponse.body.items).toEqual([
        expect.objectContaining({
          id: other.id,
          name: "Beta Org",
          membershipRole: "EDITOR",
        }),
      ]);
    });

    it("orders organizations by name then id", async () => {
      const owner = await createUser("order@example.com", "Order");
      await createOrganization("Zebra", owner.accessToken);
      await createOrganization("Alpha", owner.accessToken);
      await createOrganization("Middle", owner.accessToken);

      const response = await request(app.getHttpServer())
        .get("/api/organizations")
        .set(bearer(owner.accessToken))
        .expect(200);

      expect(response.body.items.map((item: { name: string }) => item.name)).toEqual([
        "Alpha",
        "Middle",
        "Zebra",
      ]);
    });

    it("ignores client-supplied actor identity query parameters", async () => {
      const owner = await createUser("actor-query@example.com", "Owner");
      const other = await createUser("other-actor@example.com", "Other");
      await createOrganization("Only Mine", owner.accessToken);

      const response = await request(app.getHttpServer())
        .get("/api/organizations")
        .query({ actorUserId: owner.id, userId: owner.id })
        .set(bearer(other.accessToken))
        .expect(200);

      expect(response.body.items).toEqual([]);
    });
  });

  describe("GET /api/organizations/:organizationId/brains", () => {
    it("returns 404 for inaccessible or unknown organizations", async () => {
      const owner = await createUser("brain-list-owner@example.com", "Owner");
      const stranger = await createUser(
        "brain-list-stranger@example.com",
        "Stranger",
      );
      const organization = await createOrganization(
        "Private Org",
        owner.accessToken,
      );

      await request(app.getHttpServer())
        .get(`/api/organizations/${organization.id}/brains`)
        .set(bearer(stranger.accessToken))
        .expect(404);

      await request(app.getHttpServer())
        .get("/api/organizations/11111111-1111-4111-8111-111111111111/brains")
        .set(bearer(owner.accessToken))
        .expect(404);
    });

    it("rejects invalid organization UUID", async () => {
      const owner = await createUser("uuid@example.com", "Owner");

      await request(app.getHttpServer())
        .get("/api/organizations/not-a-uuid/brains")
        .set(bearer(owner.accessToken))
        .expect(400);
    });

    it("lets OWNER see all active brains with ORGANIZATION_OWNER accessRole", async () => {
      const owner = await createUser("owner-brains@example.com", "Owner");
      const organization = await createOrganization(
        "Owner Org",
        owner.accessToken,
      );
      const zebra = await createBrain(
        owner.accessToken,
        organization.id,
        "Zebra Brain",
      );
      const alpha = await createBrain(
        owner.accessToken,
        organization.id,
        "Alpha Brain",
      );

      const response = await request(app.getHttpServer())
        .get(`/api/organizations/${organization.id}/brains`)
        .set(bearer(owner.accessToken))
        .expect(200);

      expect(response.body.items.map((item: { name: string }) => item.name)).toEqual([
        "Alpha Brain",
        "Zebra Brain",
      ]);
      expect(response.body.items).toEqual([
        expect.objectContaining({
          id: alpha.id,
          organizationId: organization.id,
          status: "ACTIVE",
          accessRole: "ORGANIZATION_OWNER",
        }),
        expect.objectContaining({
          id: zebra.id,
          accessRole: "ORGANIZATION_OWNER",
        }),
      ]);
    });

    it("lets non-owners see only brains with direct membership", async () => {
      const owner = await createUser("owner-filter@example.com", "Owner");
      const viewer = await createUser("viewer-filter@example.com", "Viewer");
      const organization = await createOrganization(
        "Filter Org",
        owner.accessToken,
      );
      await addOrganizationMember(organization.id, viewer.id, "VIEWER");

      const visible = await createBrain(
        owner.accessToken,
        organization.id,
        "Visible Brain",
      );
      await createBrain(owner.accessToken, organization.id, "Hidden Brain");
      await addBrainMember(visible.id, viewer.id, "VIEWER");

      const response = await request(app.getHttpServer())
        .get(`/api/organizations/${organization.id}/brains`)
        .set(bearer(viewer.accessToken))
        .expect(200);

      expect(response.body.items).toEqual([
        expect.objectContaining({
          id: visible.id,
          name: "Visible Brain",
          accessRole: "VIEWER",
        }),
      ]);
    });

    it("excludes brains from other organizations", async () => {
      const owner = await createUser("cross-org@example.com", "Owner");
      const orgA = await createOrganization("Org A", owner.accessToken);
      const orgB = await createOrganization("Org B", owner.accessToken);
      await createBrain(owner.accessToken, orgA.id, "A Brain");
      const brainB = await createBrain(owner.accessToken, orgB.id, "B Brain");

      const response = await request(app.getHttpServer())
        .get(`/api/organizations/${orgB.id}/brains`)
        .set(bearer(owner.accessToken))
        .expect(200);

      expect(response.body.items).toEqual([
        expect.objectContaining({ id: brainB.id, name: "B Brain" }),
      ]);
    });

    it("excludes archived brains from the navigation list", async () => {
      const owner = await createUser("archived-list@example.com", "Owner");
      const organization = await createOrganization(
        "Archive Org",
        owner.accessToken,
      );
      const active = await createBrain(
        owner.accessToken,
        organization.id,
        "Active Brain",
      );
      const archived = await createBrain(
        owner.accessToken,
        organization.id,
        "Archived Brain",
      );

      await prisma.brain.update({
        where: { id: archived.id },
        data: { status: "ARCHIVED", archivedAt: new Date() },
      });

      const response = await request(app.getHttpServer())
        .get(`/api/organizations/${organization.id}/brains`)
        .set(bearer(owner.accessToken))
        .expect(200);

      expect(response.body.items).toEqual([
        expect.objectContaining({ id: active.id, status: "ACTIVE" }),
      ]);
    });
  });

  describe("GET /api/brains/:brainId", () => {
    it("returns accessible brain detail without knowledge collections", async () => {
      const owner = await createUser("detail-owner@example.com", "Owner");
      const organization = await createOrganization(
        "Detail Org",
        owner.accessToken,
      );
      const brain = await createBrain(
        owner.accessToken,
        organization.id,
        "Detail Brain",
      );

      const response = await request(app.getHttpServer())
        .get(`/api/brains/${brain.id}`)
        .set(bearer(owner.accessToken))
        .expect(200);

      expect(response.body).toEqual({
        id: brain.id,
        organizationId: organization.id,
        name: "Detail Brain",
        status: "ACTIVE",
        accessRole: "ORGANIZATION_OWNER",
        archivedAt: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(response.body).not.toHaveProperty("sources");
      expect(response.body).not.toHaveProperty("memberships");
      expect(response.body).not.toHaveProperty("processingRuns");
    });

    it("returns 404 for missing brains", async () => {
      const owner = await createUser("missing-brain@example.com", "Owner");

      await request(app.getHttpServer())
        .get("/api/brains/11111111-1111-4111-8111-111111111111")
        .set(bearer(owner.accessToken))
        .expect(404);
    });

    it("returns 404 for inaccessible brains (no existence leak)", async () => {
      const owner = await createUser("deny-owner@example.com", "Owner");
      const stranger = await createUser("deny-stranger@example.com", "Stranger");
      const organization = await createOrganization(
        "Deny Org",
        owner.accessToken,
      );
      const brain = await createBrain(
        owner.accessToken,
        organization.id,
        "Secret Brain",
      );

      await request(app.getHttpServer())
        .get(`/api/brains/${brain.id}`)
        .set(bearer(stranger.accessToken))
        .expect(404);
    });

    it("returns archived brains with status when the actor has access", async () => {
      const owner = await createUser("archived-detail@example.com", "Owner");
      const organization = await createOrganization(
        "Archived Detail Org",
        owner.accessToken,
      );
      const brain = await createBrain(
        owner.accessToken,
        organization.id,
        "Old Brain",
      );

      const archivedAt = new Date("2026-01-15T12:00:00.000Z");
      await prisma.brain.update({
        where: { id: brain.id },
        data: { status: "ARCHIVED", archivedAt },
      });

      const response = await request(app.getHttpServer())
        .get(`/api/brains/${brain.id}`)
        .set(bearer(owner.accessToken))
        .expect(200);

      expect(response.body).toMatchObject({
        id: brain.id,
        status: "ARCHIVED",
        accessRole: "ORGANIZATION_OWNER",
        archivedAt: archivedAt.toISOString(),
      });
    });

    it("returns brain membership role for non-owner members", async () => {
      const owner = await createUser("role-owner@example.com", "Owner");
      const editor = await createUser("role-editor@example.com", "Editor");
      const organization = await createOrganization(
        "Role Org",
        owner.accessToken,
      );
      await addOrganizationMember(organization.id, editor.id, "EDITOR");
      const brain = await createBrain(
        owner.accessToken,
        organization.id,
        "Role Brain",
      );
      await addBrainMember(brain.id, editor.id, "EDITOR");

      const response = await request(app.getHttpServer())
        .get(`/api/brains/${brain.id}`)
        .set(bearer(editor.accessToken))
        .expect(200);

      expect(response.body.accessRole).toBe("EDITOR");
      expect(response.body.organizationId).toBe(organization.id);
    });

    it("rejects invalid brain UUID", async () => {
      const owner = await createUser("bad-brain-uuid@example.com", "Owner");

      await request(app.getHttpServer())
        .get("/api/brains/not-a-uuid")
        .set(bearer(owner.accessToken))
        .expect(400);
    });
  });
});
