import { ValidationPipe } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import type { App } from "supertest/types";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import { OutboxProcessor } from "../src/infrastructure/outbox/processing/outbox.processor";
import { encodeMemoryCursor } from "../src/modules/knowledge/application/memories/memory-cursor";
import { PROCESSING_ENGINE } from "../src/modules/knowledge/application/processing-execution/processing-engine.token";
import type { ProcessingEngine } from "../src/modules/knowledge/application/processing-execution/processing-engine";
import type { ProcessSourceResult } from "../src/modules/knowledge/application/processing-execution/process-source.result";
import {
  PROCESSING_EXECUTOR_CONFIG,
  type ProcessingExecutorConfig,
} from "../src/modules/knowledge/infrastructure/processing-execution/processing-executor.config";
import { ProcessingRunExecutor } from "../src/modules/knowledge/infrastructure/processing-execution/processing-run.executor";
import { bearer, registerUser, resetDatabase } from "./test-utils";

class FixedProposalEngine implements ProcessingEngine {
  result: ProcessSourceResult = {
    provider: "gemini",
    model: "gemini-3-flash-preview",
    proposals: [],
  };

  async process(): Promise<ProcessSourceResult> {
    return this.result;
  }
}

describe("Memory Query API (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let outboxProcessor: OutboxProcessor;
  let executor: ProcessingRunExecutor;
  let engine: FixedProposalEngine;

  const executorConfig: ProcessingExecutorConfig = {
    executorEnabled: false,
    pollIntervalMs: 1_000,
    batchSize: 5,
    leaseDurationMs: 180_000,
    executionTimeoutMs: 120_000,
  };

  beforeAll(async () => {
    engine = new FixedProposalEngine();

    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PROCESSING_ENGINE)
      .useValue(engine)
      .overrideProvider(PROCESSING_EXECUTOR_CONFIG)
      .useValue(executorConfig)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api");
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = moduleFixture.get(PrismaService);
    outboxProcessor = moduleFixture.get(OutboxProcessor);
    executor = moduleFixture.get(ProcessingRunExecutor);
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

  async function createOrgWithBrain(
    ownerAccessToken: string,
    name = "Memory Org",
  ) {
    const organization = await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(ownerAccessToken))
      .send({ name })
      .expect(201);
    await outboxProcessor.processBatch();
    const brain = await prisma.brain.findFirstOrThrow({
      where: { organizationId: organization.body.id },
    });
    return {
      organizationId: organization.body.id as string,
      brainId: brain.id,
    };
  }

  async function createApprovedMemories(options?: {
    ownerEmail?: string;
    memoryCount?: number;
    longContent?: boolean;
  }) {
    const owner = await createUser(
      options?.ownerEmail ?? `owner-${Date.now()}-${Math.random()}@example.com`,
    );
    const { organizationId, brainId } = await createOrgWithBrain(
      owner.accessToken,
    );
    const count = options?.memoryCount ?? 1;
    const longContent = `${"α".repeat(320)} trailing`;
    const batchSize = 10;
    let sourceId = "";
    const proposals = [];

    for (let offset = 0; offset < count; offset += batchSize) {
      const batchCount = Math.min(batchSize, count - offset);

      engine.result = {
        provider: "gemini",
        model: "gemini-3-flash-preview",
        proposals: Array.from({ length: batchCount }, (_, index) => {
          const absoluteIndex = offset + index;
          return {
            type: (["FACT", "DECISION", "PROCEDURE"] as const)[
              absoluteIndex % 3
            ],
            title: `Proposal ${absoluteIndex}`,
            content:
              absoluteIndex === 0 && options?.longContent
                ? longContent
                : `Canonical memory body ${absoluteIndex}`,
            confidence: absoluteIndex % 2 === 0 ? 0.8 : null,
          };
        }),
      };

      const source = await request(app.getHttpServer())
        .post(`/api/brains/${brainId}/sources`)
        .set(bearer(owner.accessToken))
        .send({
          title: "Source title",
          content: "Source body that must stay hidden from memory responses.",
        })
        .expect(201);

      sourceId = source.body.id as string;
      await outboxProcessor.processBatch();
      await executor.processBatch();

      const batchProposals = await prisma.knowledgeProposal.findMany({
        where: { sourceId },
        orderBy: { ordinal: "asc" },
      });
      proposals.push(...batchProposals);

      for (const proposal of batchProposals) {
        await request(app.getHttpServer())
          .post(
            `/api/brains/${brainId}/knowledge-proposals/${proposal.id}/approve`,
          )
          .set(bearer(owner.accessToken))
          .send({
            expectedUpdatedAt: proposal.updatedAt.toISOString(),
          })
          .expect(200);
      }
    }

    const memories = await prisma.memory.findMany({
      where: { brainId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    return {
      owner,
      organizationId,
      brainId,
      sourceId,
      proposals,
      memories,
    };
  }

  function list(
    brainId: string,
    actorAccessToken: string,
    query: Record<string, string | number | undefined> = {},
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/memories`)
      .set(bearer(actorAccessToken))
      .query(query);
  }

  function detail(
    brainId: string,
    memoryId: string,
    actorAccessToken: string,
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/memories/${memoryId}`)
      .set(bearer(actorAccessToken));
  }

  it("allows OWNER, ADMIN, EDITOR and VIEWER to list Memories", async () => {
    const ctx = await createApprovedMemories();
    const admin = await createUser("memory-admin@example.com");
    const editor = await createUser("memory-editor@example.com");
    const viewer = await createUser("memory-viewer@example.com");

    await prisma.organizationMembership.createMany({
      data: [
        { organizationId: ctx.organizationId, userId: admin.id, role: "ADMIN" },
        {
          organizationId: ctx.organizationId,
          userId: editor.id,
          role: "EDITOR",
        },
        {
          organizationId: ctx.organizationId,
          userId: viewer.id,
          role: "VIEWER",
        },
      ],
    });
    await prisma.brainMembership.createMany({
      data: [
        { brainId: ctx.brainId, userId: admin.id, role: "ADMIN" },
        { brainId: ctx.brainId, userId: editor.id, role: "EDITOR" },
        { brainId: ctx.brainId, userId: viewer.id, role: "VIEWER" },
      ],
    });

    await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    await list(ctx.brainId, admin.accessToken).expect(200);
    await list(ctx.brainId, editor.accessToken).expect(200);
    await list(ctx.brainId, viewer.accessToken).expect(200);
  });

  it("denies org non-owner without Brain membership and unrelated users", async () => {
    const ctx = await createApprovedMemories();
    const orgMember = await createUser("org-member@example.com");
    const stranger = await createUser("stranger@example.com");

    await prisma.organizationMembership.create({
      data: {
        organizationId: ctx.organizationId,
        userId: orgMember.id,
        role: "VIEWER",
      },
    });

    await list(ctx.brainId, orgMember.accessToken).expect(403);
    await list(ctx.brainId, stranger.accessToken).expect(403);
  });

  it("rejects listing and reading Memories without authentication", async () => {
    const ctx = await createApprovedMemories();
    const memory = ctx.memories[0]!;

    await request(app.getHttpServer())
      .get(`/api/brains/${ctx.brainId}/memories`)
      .expect(401);

    await request(app.getHttpServer())
      .get(`/api/brains/${ctx.brainId}/memories/${memory.id}`)
      .expect(401);
  });

  it("rejects legacy actorUserId query parameter on Memory endpoints", async () => {
    const ctx = await createApprovedMemories();
    const memory = ctx.memories[0]!;

    await request(app.getHttpServer())
      .get(`/api/brains/${ctx.brainId}/memories`)
      .set(bearer(ctx.owner.accessToken))
      .query({ actorUserId: ctx.owner.id })
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/brains/${ctx.brainId}/memories/${memory.id}`)
      .set(bearer(ctx.owner.accessToken))
      .query({ actorUserId: ctx.owner.id })
      .expect(400);
  });

  it("returns 404 for missing Brain and 409 for archived Brain", async () => {
    const ctx = await createApprovedMemories();

    await list("00000000-0000-4000-8000-000000000099", ctx.owner.accessToken).expect(
      404,
    );

    await prisma.brain.update({
      where: { id: ctx.brainId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });

    await list(ctx.brainId, ctx.owner.accessToken).expect(409);
  });

  it("defaults to ACTIVE and supports status/type/source/proposal/creator filters", async () => {
    const ctx = await createApprovedMemories({ memoryCount: 3 });
    const [first] = ctx.memories;

    await prisma.memory.update({
      where: { id: first!.id },
      data: { status: "ARCHIVED" },
    });

    const defaultList = await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    expect(defaultList.body.items).toHaveLength(2);
    expect(
      defaultList.body.items.every(
        (item: { status: string }) => item.status === "ACTIVE",
      ),
    ).toBe(true);

    const active = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "ACTIVE",
    }).expect(200);
    expect(active.body.items).toHaveLength(2);

    const archived = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "ARCHIVED",
    }).expect(200);
    expect(archived.body.items).toHaveLength(1);
    expect(archived.body.items[0].id).toBe(first!.id);

    for (const type of ["FACT", "DECISION", "PROCEDURE"] as const) {
      const response = await list(ctx.brainId, ctx.owner.accessToken, {
        status: "ACTIVE",
        type,
      }).expect(200);
      expect(
        response.body.items.every(
          (item: { type: string }) => item.type === type,
        ),
      ).toBe(true);
    }

    const bySource = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "ACTIVE",
      sourceId: ctx.sourceId,
    }).expect(200);
    expect(bySource.body.items.length).toBeGreaterThan(0);

    const activeMemory = ctx.memories.find((memory) => memory.id !== first!.id)!;
    const byProposal = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "ACTIVE",
      knowledgeProposalId: activeMemory.knowledgeProposalId,
    }).expect(200);
    expect(byProposal.body.items).toHaveLength(1);
    expect(byProposal.body.items[0].id).toBe(activeMemory.id);

    const byCreator = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "ACTIVE",
      createdById: ctx.owner.id,
    }).expect(200);
    expect(byCreator.body.items).toHaveLength(2);

    const combined = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "ACTIVE",
      type: activeMemory.type,
      sourceId: ctx.sourceId,
      knowledgeProposalId: activeMemory.knowledgeProposalId,
      createdById: ctx.owner.id,
    }).expect(200);
    expect(combined.body.items).toHaveLength(1);
    expect(combined.body.items[0].id).toBe(activeMemory.id);
  });

  it("applies default and custom limits and rejects invalid query values", async () => {
    const ctx = await createApprovedMemories({ memoryCount: 25 });

    const defaultLimit = await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    expect(defaultLimit.body.items).toHaveLength(20);
    expect(defaultLimit.body.nextCursor).toEqual(expect.any(String));

    const custom = await list(ctx.brainId, ctx.owner.accessToken, { limit: 5 }).expect(
      200,
    );
    expect(custom.body.items).toHaveLength(5);

    await list(ctx.brainId, ctx.owner.accessToken, { limit: 0 }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, { limit: 101 }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, { status: "PENDING" }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, { type: "NOTE" }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, {
      sourceId: "not-a-uuid",
    }).expect(400);
  });

  it("paginates with stable cursors including equal createdAt ties", async () => {
    const ctx = await createApprovedMemories({ memoryCount: 3 });
    const fixedCreatedAt = new Date("2026-01-01T00:00:00.000Z");

    await prisma.memory.updateMany({
      where: { brainId: ctx.brainId },
      data: { createdAt: fixedCreatedAt },
    });

    const ordered = await prisma.memory.findMany({
      where: { brainId: ctx.brainId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const page1 = await list(ctx.brainId, ctx.owner.accessToken, { limit: 2 }).expect(
      200,
    );
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    expect(page1.body.items.map((item: { id: string }) => item.id)).toEqual([
      ordered[0]!.id,
      ordered[1]!.id,
    ]);

    const page2 = await list(ctx.brainId, ctx.owner.accessToken, {
      limit: 2,
      cursor: page1.body.nextCursor,
    }).expect(200);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.items[0].id).toBe(ordered[2]!.id);
    expect(page2.body.nextCursor).toBeNull();

    const ids = [
      ...page1.body.items.map((item: { id: string }) => item.id),
      ...page2.body.items.map((item: { id: string }) => item.id),
    ];
    expect(new Set(ids).size).toBe(3);
  });

  it("rejects malformed memory cursors", async () => {
    const ctx = await createApprovedMemories();

    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: "%%%",
    }).expect(400);

    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: "v2.eyJjcmVhdGVkQXQiOiIyMDI2LTAxLTAxVDAwOjAwOjAwLjAwMFoiLCJpZCI6IjAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDAwMSJ9",
    }).expect(400);

    const invalidShape = Buffer.from(JSON.stringify({ id: "only" }), "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: `v1.${invalidShape}`,
    }).expect(400);

    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: encodeMemoryCursor({
        createdAt: "not-a-date",
        id: "00000000-0000-4000-8000-000000000001",
      }),
    }).expect(400);

    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: encodeMemoryCursor({
        createdAt: "2026-01-01T00:00:00.000Z",
        id: "not-a-uuid",
      }),
    }).expect(400);
  });

  it("returns bounded previews and safe list provenance without full content", async () => {
    const ctx = await createApprovedMemories({
      memoryCount: 2,
      longContent: true,
    });

    const response = await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    const longItem = response.body.items.find(
      (item: { contentPreview: string }) =>
        item.contentPreview.endsWith("…"),
    );
    const shortItem = response.body.items.find(
      (item: { contentPreview: string }) =>
        !item.contentPreview.endsWith("…"),
    );

    expect(longItem).toBeDefined();
    expect(Array.from(longItem.contentPreview.replace(/…$/u, "")).length).toBe(
      300,
    );
    expect(shortItem).toBeDefined();
    expect(shortItem.contentPreview).not.toContain("…");

    const serialized = JSON.stringify(response.body);
    expect(serialized).not.toContain("Source body that must stay hidden");
    expect(response.body.items[0]).not.toHaveProperty("content");
    expect(response.body.items[0].provenance).toEqual({
      sourceId: ctx.sourceId,
      knowledgeProposalId: expect.any(String),
      createdById: ctx.owner.id,
    });
  });

  it("returns Memory detail with Source and Proposal provenance", async () => {
    const ctx = await createApprovedMemories({ memoryCount: 1 });
    const memory = ctx.memories[0]!;
    const proposal = ctx.proposals[0]!;
    const viewer = await createUser("detail-viewer@example.com");

    await prisma.organizationMembership.create({
      data: {
        organizationId: ctx.organizationId,
        userId: viewer.id,
        role: "VIEWER",
      },
    });
    await prisma.brainMembership.create({
      data: { brainId: ctx.brainId, userId: viewer.id, role: "VIEWER" },
    });

    const ownerDetail = await detail(
      ctx.brainId,
      memory.id,
      ctx.owner.accessToken,
    ).expect(200);
    const viewerDetail = await detail(ctx.brainId, memory.id, viewer.accessToken).expect(
      200,
    );

    expect(ownerDetail.body).toMatchObject({
      id: memory.id,
      organizationId: ctx.organizationId,
      brainId: ctx.brainId,
      title: memory.title,
      content: memory.content,
      createdById: ctx.owner.id,
      source: {
        id: ctx.sourceId,
        type: "PLAIN_TEXT",
        title: "Source title",
      },
      proposal: {
        id: proposal.id,
        type: proposal.type,
        title: proposal.title,
        confidence: 0.8,
        reviewedById: ctx.owner.id,
      },
    });
    expect(typeof ownerDetail.body.source.createdAt).toBe("string");
    expect(typeof ownerDetail.body.proposal.reviewedAt).toBe("string");
    expect(viewerDetail.body.id).toBe(memory.id);

    const serialized = JSON.stringify(ownerDetail.body);
    expect(serialized).not.toContain(
      "Source body that must stay hidden from memory responses.",
    );
    expect(ownerDetail.body.proposal).not.toHaveProperty("content");
    expect(ownerDetail.body.source).not.toHaveProperty("content");
  });

  it("returns 404 for missing or cross-Brain Memories and 400 for invalid UUID", async () => {
    const ctx = await createApprovedMemories({ memoryCount: 1 });
    const other = await createApprovedMemories({
      ownerEmail: "other-memory-owner@example.com",
      memoryCount: 1,
    });

    await detail(
      ctx.brainId,
      "00000000-0000-4000-8000-000000000077",
      ctx.owner.accessToken,
    ).expect(404);

    await detail(ctx.brainId, other.memories[0]!.id, ctx.owner.accessToken).expect(404);

    await request(app.getHttpServer())
      .get(`/api/brains/${ctx.brainId}/memories/not-a-uuid`)
      .set(bearer(ctx.owner.accessToken))
      .expect(400);
  });

  it("does not write audits or mutate Memories during reads", async () => {
    const ctx = await createApprovedMemories({ memoryCount: 1 });
    const memory = ctx.memories[0]!;
    const auditsBefore = await prisma.auditRecord.count({
      where: { organizationId: ctx.organizationId },
    });

    await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    await detail(ctx.brainId, memory.id, ctx.owner.accessToken).expect(200);

    const refreshed = await prisma.memory.findUniqueOrThrow({
      where: { id: memory.id },
    });
    expect(refreshed.status).toBe(memory.status);
    expect(refreshed.updatedAt.toISOString()).toBe(memory.updatedAt.toISOString());
    expect(
      await prisma.auditRecord.count({
        where: { organizationId: ctx.organizationId },
      }),
    ).toBe(auditsBefore);
  });
});
