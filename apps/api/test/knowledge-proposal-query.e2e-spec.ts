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
import { encodeKnowledgeProposalCursor } from "../src/modules/knowledge/application/knowledge-proposals/knowledge-proposal-cursor";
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
    proposals: [
      {
        type: "FACT",
        title: "Database",
        content: "The API uses PostgreSQL as its primary database.",
        confidence: 0.9,
      },
    ],
  };

  async process(): Promise<ProcessSourceResult> {
    return this.result;
  }
}

describe("Knowledge Proposal Query API (e2e)", () => {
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
    name = "Query Org",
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

  async function createProcessedProposals(options?: {
    ownerEmail?: string;
    proposalCount?: number;
    longContent?: boolean;
  }) {
    const owner = await createUser(
      options?.ownerEmail ?? `owner-${Date.now()}-${Math.random()}@example.com`,
    );
    const { organizationId, brainId } = await createOrgWithBrain(
      owner.accessToken,
    );

    const content = options?.longContent
      ? `${"α".repeat(320)} trailing`
      : "The API uses PostgreSQL as its primary database.";

    engine.result = {
      provider: "gemini",
      model: "gemini-3-flash-preview",
      proposals: Array.from({ length: options?.proposalCount ?? 1 }, (_, index) => ({
        type: (["FACT", "DECISION", "PROCEDURE"] as const)[index % 3],
        title: `Proposal ${index}`,
        content: index === 0 && options?.longContent ? content : `Content ${index}`,
        confidence: index % 2 === 0 ? 0.75 : null,
      })),
    };

    const source = await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(owner.accessToken))
      .send({
        title: "Source title",
        content: "Source body that must stay hidden from list responses.",
      })
      .expect(201);

    await outboxProcessor.processBatch();
    await executor.processBatch();

    const proposals = await prisma.knowledgeProposal.findMany({
      where: { brainId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const run = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: source.body.id },
    });

    return {
      owner,
      organizationId,
      brainId,
      sourceId: source.body.id as string,
      run,
      proposals,
    };
  }

  function list(
    brainId: string,
    actorAccessToken: string,
    query: Record<string, string | number | undefined> = {},
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/knowledge-proposals`)
      .set(bearer(actorAccessToken))
      .query(query);
  }

  function detail(
    brainId: string,
    proposalId: string,
    actorAccessToken: string,
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/knowledge-proposals/${proposalId}`)
      .set(bearer(actorAccessToken));
  }

  it("allows OWNER, ADMIN, EDITOR and VIEWER to list proposals", async () => {
    const ctx = await createProcessedProposals();
    const admin = await createUser("brain-admin@example.com");
    const editor = await createUser("brain-editor@example.com");
    const viewer = await createUser("brain-viewer@example.com");

    await prisma.organizationMembership.createMany({
      data: [
        { organizationId: ctx.organizationId, userId: admin.id, role: "ADMIN" },
        { organizationId: ctx.organizationId, userId: editor.id, role: "EDITOR" },
        { organizationId: ctx.organizationId, userId: viewer.id, role: "VIEWER" },
      ],
    });
    await prisma.brainMembership.createMany({
      data: [
        { brainId: ctx.brainId, userId: admin.id, role: "ADMIN" },
        { brainId: ctx.brainId, userId: editor.id, role: "EDITOR" },
        { brainId: ctx.brainId, userId: viewer.id, role: "VIEWER" },
      ],
    });

    for (const actor of [ctx.owner, admin, editor, viewer]) {
      const response = await list(ctx.brainId, actor.accessToken).expect(200);
      expect(response.body.items).toHaveLength(1);
      expect(response.body.nextCursor).toBeNull();
    }
  });

  it("denies org non-owners without brain membership and unrelated users", async () => {
    const ctx = await createProcessedProposals();
    const orgAdmin = await createUser("org-admin-no-brain@example.com");
    const outsider = await createUser("outsider@example.com");

    await prisma.organizationMembership.create({
      data: {
        organizationId: ctx.organizationId,
        userId: orgAdmin.id,
        role: "ADMIN",
      },
    });

    await list(ctx.brainId, orgAdmin.accessToken).expect(403);
    await list(ctx.brainId, outsider.accessToken).expect(403);
  });

  it("returns 404 for missing Brain and 409 for archived Brain", async () => {
    const ctx = await createProcessedProposals();

    await list("00000000-0000-4000-8000-000000000000", ctx.owner.accessToken).expect(404);

    await prisma.brain.update({
      where: { id: ctx.brainId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    await list(ctx.brainId, ctx.owner.accessToken).expect(409);
  });

  it("applies default PENDING_REVIEW and explicit status/type/source/run filters", async () => {
    const ctx = await createProcessedProposals({ proposalCount: 3 });

    const byType = Object.fromEntries(
      ctx.proposals.map((proposal) => [proposal.type, proposal]),
    );

    await prisma.knowledgeProposal.update({
      where: { id: byType.DECISION!.id },
      data: { status: "APPROVED", reviewedAt: new Date() },
    });
    await prisma.knowledgeProposal.update({
      where: { id: byType.PROCEDURE!.id },
      data: {
        status: "REJECTED",
        reviewedAt: new Date(),
        rejectionReason: "Not durable",
      },
    });

    const defaultList = await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    expect(defaultList.body.items).toHaveLength(1);
    expect(defaultList.body.items[0].status).toBe("PENDING_REVIEW");
    expect(defaultList.body.items[0].type).toBe("FACT");

    const approved = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "APPROVED",
    }).expect(200);
    expect(approved.body.items).toHaveLength(1);
    expect(approved.body.items[0].status).toBe("APPROVED");
    expect(approved.body.items[0].type).toBe("DECISION");

    const rejected = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "REJECTED",
    }).expect(200);
    expect(rejected.body.items).toHaveLength(1);
    expect(rejected.body.items[0].status).toBe("REJECTED");
    expect(rejected.body.items[0].type).toBe("PROCEDURE");

    const facts = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "PENDING_REVIEW",
      type: "FACT",
    }).expect(200);
    expect(facts.body.items).toHaveLength(1);
    expect(facts.body.items[0].type).toBe("FACT");

    const decisions = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "APPROVED",
      type: "DECISION",
    }).expect(200);
    expect(decisions.body.items).toHaveLength(1);
    expect(decisions.body.items[0].type).toBe("DECISION");

    const procedures = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "REJECTED",
      type: "PROCEDURE",
    }).expect(200);
    expect(procedures.body.items).toHaveLength(1);
    expect(procedures.body.items[0].type).toBe("PROCEDURE");

    const bySource = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "PENDING_REVIEW",
      sourceId: ctx.sourceId,
    }).expect(200);
    expect(bySource.body.items).toHaveLength(1);

    const byRun = await list(ctx.brainId, ctx.owner.accessToken, {
      status: "PENDING_REVIEW",
      processingRunId: ctx.run.id,
      type: "FACT",
      sourceId: ctx.sourceId,
    }).expect(200);
    expect(byRun.body.items).toHaveLength(1);
  });

  it("validates limit and filter inputs", async () => {
    const ctx = await createProcessedProposals();

    await list(ctx.brainId, ctx.owner.accessToken, { limit: 101 }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, { limit: 0 }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, { status: "NOPE" }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, { type: "ADMIN" }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, { sourceId: "not-a-uuid" }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, {
      processingRunId: "not-a-uuid",
    }).expect(400);
  });

  it("paginates with cursors without duplicates, including equal createdAt", async () => {
    const owner = await createUser("cursor-owner@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(
      owner.accessToken,
    );
    const source = await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(owner.accessToken))
      .send({ content: "Seed source" })
      .expect(201);
    await outboxProcessor.processBatch();
    await executor.processBatch();
    const run = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: source.body.id },
    });

    const sharedCreatedAt = new Date("2026-01-01T00:00:00.000Z");
    const ids = [
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
    ];

    await prisma.knowledgeProposal.deleteMany({ where: { brainId } });
    await prisma.knowledgeProposal.createMany({
      data: ids.map((id, index) => ({
        id,
        organizationId,
        brainId,
        sourceId: source.body.id,
        processingRunId: run.id,
        ordinal: index + 10,
        type: "FACT",
        status: "PENDING_REVIEW",
        title: `Item ${index}`,
        content: `Body ${index}`,
        confidence: null,
        createdAt: index < 3 ? sharedCreatedAt : new Date("2025-12-31T00:00:00.000Z"),
        updatedAt: new Date(),
      })),
    });

    const first = await list(brainId, owner.accessToken, { limit: 2 }).expect(200);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    expect(first.body.items.map((item: { id: string }) => item.id)).toEqual([
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
    ]);

    const second = await list(brainId, owner.accessToken, {
      limit: 2,
      cursor: first.body.nextCursor,
    }).expect(200);
    expect(second.body.items).toHaveLength(2);
    expect(second.body.items.map((item: { id: string }) => item.id)).toEqual([
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
    ]);

    const allIds = [
      ...first.body.items.map((item: { id: string }) => item.id),
      ...second.body.items.map((item: { id: string }) => item.id),
    ];
    expect(new Set(allIds).size).toBe(4);
  });

  it("rejects invalid cursors", async () => {
    const ctx = await createProcessedProposals();

    await list(ctx.brainId, ctx.owner.accessToken, { cursor: "%%%" }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: `v1.${Buffer.from(JSON.stringify({ foo: "bar" })).toString("base64url")}`,
    }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: encodeKnowledgeProposalCursor({
        createdAt: "not-a-date",
        id: "11111111-1111-4111-8111-111111111111",
      }),
    }).expect(400);
    await list(ctx.brainId, ctx.owner.accessToken, {
      cursor: encodeKnowledgeProposalCursor({
        createdAt: new Date().toISOString(),
        id: "not-a-uuid",
      }),
    }).expect(400);
  });

  it("maps previews, confidence, and omits sensitive fields from list responses", async () => {
    const ctx = await createProcessedProposals({
      longContent: true,
      proposalCount: 1,
    });

    const response = await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    const item = response.body.items[0];
    const previewPoints = Array.from(item.contentPreview.replace(/…$/u, ""));
    expect(previewPoints.length).toBeLessThanOrEqual(300);
    expect(item.contentPreview.endsWith("…")).toBe(true);
    expect(typeof item.confidence === "number" || item.confidence === null).toBe(
      true,
    );
    expect(JSON.stringify(response.body)).not.toContain(
      "Source body that must stay hidden",
    );
    expect(item).not.toHaveProperty("content");
    expect(item.processingRun).not.toHaveProperty("errorMessage");
    expect(item.processingRun).not.toHaveProperty("executionToken");
    expect(item.processingRun).not.toHaveProperty("lockedBy");

    const short = await createProcessedProposals({
      ownerEmail: "short-preview@example.com",
      proposalCount: 1,
    });
    const shortList = await list(short.brainId, short.owner.accessToken).expect(200);
    expect(shortList.body.items[0].contentPreview.endsWith("…")).toBe(false);
  });

  it("returns detail for OWNER and VIEWER with provenance and without Source content", async () => {
    const ctx = await createProcessedProposals();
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

    const proposalId = ctx.proposals[0]!.id;
    const before = await prisma.knowledgeProposal.findUniqueOrThrow({
      where: { id: proposalId },
    });

    for (const actor of [ctx.owner, viewer]) {
      const response = await detail(ctx.brainId, proposalId, actor.accessToken).expect(200);
      expect(response.body).toMatchObject({
        id: proposalId,
        organizationId: ctx.organizationId,
        brainId: ctx.brainId,
        content: before.content,
        source: {
          id: ctx.sourceId,
          type: "PLAIN_TEXT",
          title: "Source title",
        },
        processingRun: {
          id: ctx.run.id,
          attemptNumber: 1,
          trigger: "SOURCE_SUBMITTED",
          provider: "gemini",
          model: "gemini-3-flash-preview",
        },
        review: {
          reviewedById: null,
          reviewedAt: null,
          rejectionReason: null,
        },
      });
      expect(response.body.source).not.toHaveProperty("content");
      expect(JSON.stringify(response.body)).not.toContain(
        "Source body that must stay hidden",
      );
    }

    const after = await prisma.knowledgeProposal.findUniqueOrThrow({
      where: { id: proposalId },
    });
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
    expect(after.status).toBe(before.status);
  });

  it("scopes detail lookups to the selected Brain and validates proposal UUID", async () => {
    const first = await createProcessedProposals({
      ownerEmail: "scope-a@example.com",
    });
    const second = await createProcessedProposals({
      ownerEmail: "scope-b@example.com",
    });

    await detail(
      first.brainId,
      "00000000-0000-4000-8000-000000000000",
      first.owner.accessToken,
    ).expect(404);

    await detail(
      first.brainId,
      second.proposals[0]!.id,
      first.owner.accessToken,
    ).expect(404);

    await request(app.getHttpServer())
      .get(`/api/brains/${first.brainId}/knowledge-proposals/not-a-uuid`)
      .set(bearer(first.owner.accessToken))
      .expect(400);
  });

  it("creates no audit records for list or detail reads", async () => {
    const ctx = await createProcessedProposals();
    const before = await prisma.auditRecord.count();

    await list(ctx.brainId, ctx.owner.accessToken).expect(200);
    await detail(ctx.brainId, ctx.proposals[0]!.id, ctx.owner.accessToken).expect(200);

    expect(await prisma.auditRecord.count()).toBe(before);
  });
});
