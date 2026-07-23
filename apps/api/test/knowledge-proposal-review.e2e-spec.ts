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
import {
  KNOWLEDGE_PROPOSAL_APPROVED_AUDIT_ACTION,
  KNOWLEDGE_PROPOSAL_REJECTED_AUDIT_ACTION,
  MEMORY_CREATED_AUDIT_ACTION,
} from "../src/modules/audit/application/audit-actions";
import { AuditWriter } from "../src/modules/audit/application/audit-writer";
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
      {
        type: "DECISION",
        title: "Architecture",
        content: "Chose a modular monolith.",
        confidence: 0.8,
      },
    ],
  };

  async process(): Promise<ProcessSourceResult> {
    return this.result;
  }
}

describe("Knowledge Proposal Review Commands (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let outboxProcessor: OutboxProcessor;
  let executor: ProcessingRunExecutor;
  let auditWriter: AuditWriter;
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
    auditWriter = moduleFixture.get(AuditWriter);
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
    name = "Review Org",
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

  async function createPendingContext(options?: {
    ownerEmail?: string;
    proposalCount?: number;
  }) {
    const owner = await createUser(
      options?.ownerEmail ?? `owner-${Date.now()}-${Math.random()}@example.com`,
    );
    const { organizationId, brainId } = await createOrgWithBrain(
      owner.accessToken,
    );

    engine.result = {
      provider: "gemini",
      model: "gemini-3-flash-preview",
      proposals: Array.from(
        { length: options?.proposalCount ?? 2 },
        (_, index) => ({
          type: (["FACT", "DECISION", "PROCEDURE"] as const)[index % 3],
          title: `Proposal ${index}`,
          content: `AI content ${index}`,
          confidence: 0.7,
        }),
      ),
    };

    const source = await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(owner.accessToken))
      .send({
        title: "Source title",
        content: "Source body must not appear in audits.",
      })
      .expect(201);

    await outboxProcessor.processBatch();
    await executor.processBatch();

    const proposals = await prisma.knowledgeProposal.findMany({
      where: { brainId },
      orderBy: { ordinal: "asc" },
    });

    return {
      owner,
      organizationId,
      brainId,
      sourceId: source.body.id as string,
      proposals,
    };
  }

  function approve(
    brainId: string,
    proposalId: string,
    body: Record<string, unknown>,
  ) {
    const { actorAccessToken, ...rest } = body as {
      actorAccessToken: string;
    } & Record<string, unknown>;
    return request(app.getHttpServer())
      .post(`/api/brains/${brainId}/knowledge-proposals/${proposalId}/approve`)
      .set(bearer(actorAccessToken))
      .send(rest);
  }

  function reject(
    brainId: string,
    proposalId: string,
    body: Record<string, unknown>,
  ) {
    const { actorAccessToken, ...rest } = body as {
      actorAccessToken: string;
    } & Record<string, unknown>;
    return request(app.getHttpServer())
      .post(`/api/brains/${brainId}/knowledge-proposals/${proposalId}/reject`)
      .set(bearer(actorAccessToken))
      .send(rest);
  }

  it("allows OWNER, ADMIN and EDITOR to approve; VIEWER and unrelated denied", async () => {
    const ctx = await createPendingContext({ proposalCount: 3 });
    const admin = await createUser("brain-admin@example.com");
    const editor = await createUser("brain-editor@example.com");
    const viewer = await createUser("brain-viewer@example.com");
    const orgMember = await createUser("org-member@example.com");
    const stranger = await createUser("stranger@example.com");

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
        {
          organizationId: ctx.organizationId,
          userId: orgMember.id,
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

    const [first, second, third] = ctx.proposals;
    expect(first && second && third).toBeTruthy();

    await approve(ctx.brainId, first!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: first!.updatedAt.toISOString(),
    }).expect(200);

    await approve(ctx.brainId, second!.id, {
      actorAccessToken: admin.accessToken,
      expectedUpdatedAt: second!.updatedAt.toISOString(),
    }).expect(200);

    await approve(ctx.brainId, third!.id, {
      actorAccessToken: editor.accessToken,
      expectedUpdatedAt: third!.updatedAt.toISOString(),
    }).expect(200);

    const more = await createPendingContext({ proposalCount: 1 });
    await approve(more.brainId, more.proposals[0]!.id, {
      actorAccessToken: viewer.accessToken,
      expectedUpdatedAt: more.proposals[0]!.updatedAt.toISOString(),
    }).expect(403);
    await approve(more.brainId, more.proposals[0]!.id, {
      actorAccessToken: orgMember.accessToken,
      expectedUpdatedAt: more.proposals[0]!.updatedAt.toISOString(),
    }).expect(403);
    await approve(more.brainId, more.proposals[0]!.id, {
      actorAccessToken: stranger.accessToken,
      expectedUpdatedAt: more.proposals[0]!.updatedAt.toISOString(),
    }).expect(403);
  });

  it("returns 404 for missing Brain and 409 for archived Brain", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;

    await approve("00000000-0000-4000-8000-000000000099", proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: proposal.updatedAt.toISOString(),
    }).expect(404);

    await prisma.brain.update({
      where: { id: ctx.brainId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: proposal.updatedAt.toISOString(),
    }).expect(409);
  });

  it("returns 404 for missing or cross-Brain proposal IDs", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const other = await createPendingContext({
      ownerEmail: "other-owner@example.com",
      proposalCount: 1,
    });

    await approve(ctx.brainId, "00000000-0000-4000-8000-000000000088", {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: ctx.proposals[0]!.updatedAt.toISOString(),
    }).expect(404);

    await approve(ctx.brainId, other.proposals[0]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: other.proposals[0]!.updatedAt.toISOString(),
    }).expect(404);
  });

  it("approves PENDING_REVIEW into Memory with audits and optional overrides", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;

    await prisma.knowledgeProposal.update({
      where: { id: proposal.id },
      data: { rejectionReason: "stale reason" },
    });
    const refreshed = await prisma.knowledgeProposal.findUniqueOrThrow({
      where: { id: proposal.id },
    });

    const response = await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: refreshed.updatedAt.toISOString(),
      title: "  Canonical title  ",
      content: " Canonical memory content ",
    }).expect(200);

    expect(response.body.proposal).toMatchObject({
      id: proposal.id,
      status: "APPROVED",
      reviewedById: ctx.owner.id,
    });
    expect(typeof response.body.proposal.reviewedAt).toBe("string");
    expect(typeof response.body.proposal.updatedAt).toBe("string");
    expect(response.body.memory).toMatchObject({
      organizationId: ctx.organizationId,
      brainId: ctx.brainId,
      sourceId: ctx.sourceId,
      knowledgeProposalId: proposal.id,
      type: proposal.type,
      status: "ACTIVE",
      title: "Canonical title",
      content: "Canonical memory content",
      createdById: ctx.owner.id,
    });
    expect(typeof response.body.memory.createdAt).toBe("string");
    expect(typeof response.body.memory.updatedAt).toBe("string");

    const persistedProposal = await prisma.knowledgeProposal.findUniqueOrThrow({
      where: { id: proposal.id },
    });
    expect(persistedProposal.status).toBe("APPROVED");
    expect(persistedProposal.reviewedById).toBe(ctx.owner.id);
    expect(persistedProposal.reviewedAt).not.toBeNull();
    expect(persistedProposal.rejectionReason).toBeNull();
    expect(persistedProposal.title).toBe(proposal.title);
    expect(persistedProposal.content).toBe(proposal.content);

    expect(await prisma.memory.count({ where: { knowledgeProposalId: proposal.id } })).toBe(1);

    const approvedAudits = await prisma.auditRecord.findMany({
      where: {
        action: KNOWLEDGE_PROPOSAL_APPROVED_AUDIT_ACTION,
        resourceId: proposal.id,
      },
    });
    const memoryAudits = await prisma.auditRecord.findMany({
      where: {
        action: MEMORY_CREATED_AUDIT_ACTION,
        resourceId: response.body.memory.id,
      },
    });
    expect(approvedAudits).toHaveLength(1);
    expect(memoryAudits).toHaveLength(1);
    expect(approvedAudits[0]?.metadata).toMatchObject({
      sourceId: ctx.sourceId,
      processingRunId: proposal.processingRunId,
      memoryId: response.body.memory.id,
      usedTitleOverride: true,
      usedContentOverride: true,
    });
    expect(memoryAudits[0]?.metadata).toMatchObject({
      sourceId: ctx.sourceId,
      knowledgeProposalId: proposal.id,
      memoryType: proposal.type,
    });

    const auditJson = JSON.stringify([approvedAudits[0]?.metadata, memoryAudits[0]?.metadata]);
    expect(auditJson).not.toContain(proposal.title);
    expect(auditJson).not.toContain(proposal.content);
    expect(auditJson).not.toContain("Canonical memory content");
    expect(auditJson).not.toContain("Source body");
  });

  it("defaults Memory title and content from the Proposal", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;

    const response = await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: proposal.updatedAt.toISOString(),
    }).expect(200);

    expect(response.body.memory.title).toBe(proposal.title);
    expect(response.body.memory.content).toBe(proposal.content);
  });

  it("rolls back approval when Memory insert or audits fail", async () => {
    const ctx = await createPendingContext({ proposalCount: 3 });

    const originalTransaction = prisma.$transaction.bind(prisma);
    const memoryFailSpy = jest
      .spyOn(prisma, "$transaction")
      .mockImplementation(((
        input: Parameters<PrismaService["$transaction"]>[0],
        options?: Parameters<PrismaService["$transaction"]>[1],
      ) => {
        if (typeof input === "function") {
          return originalTransaction(async (tx) => {
            Object.defineProperty(tx.memory, "create", {
              configurable: true,
              value: async () => {
                throw new Error("Forced Memory insert failure");
              },
            });
            return input(tx);
          }, options);
        }
        return originalTransaction(input as never, options);
      }) as typeof prisma.$transaction);

    await approve(ctx.brainId, ctx.proposals[0]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: ctx.proposals[0]!.updatedAt.toISOString(),
    }).expect(500);
    memoryFailSpy.mockRestore();

    expect(
      await prisma.knowledgeProposal.findUniqueOrThrow({
        where: { id: ctx.proposals[0]!.id },
      }),
    ).toMatchObject({ status: "PENDING_REVIEW" });
    expect(await prisma.memory.count()).toBe(0);

    const firstAuditFail = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced proposal-approved audit failure"));
    await approve(ctx.brainId, ctx.proposals[1]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: ctx.proposals[1]!.updatedAt.toISOString(),
    }).expect(500);
    firstAuditFail.mockRestore();

    expect(
      await prisma.knowledgeProposal.findUniqueOrThrow({
        where: { id: ctx.proposals[1]!.id },
      }),
    ).toMatchObject({ status: "PENDING_REVIEW" });
    expect(
      await prisma.memory.count({
        where: { knowledgeProposalId: ctx.proposals[1]!.id },
      }),
    ).toBe(0);
    expect(
      await prisma.auditRecord.count({
        where: {
          OR: [
            { action: KNOWLEDGE_PROPOSAL_APPROVED_AUDIT_ACTION },
            { action: MEMORY_CREATED_AUDIT_ACTION },
          ],
        },
      }),
    ).toBe(0);

    const secondAuditFail = jest
      .spyOn(auditWriter, "write")
      .mockResolvedValueOnce({ id: "00000000-0000-4000-8000-000000000001" })
      .mockRejectedValueOnce(new Error("Forced memory-created audit failure"));
    await approve(ctx.brainId, ctx.proposals[2]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: ctx.proposals[2]!.updatedAt.toISOString(),
    }).expect(500);
    secondAuditFail.mockRestore();

    expect(
      await prisma.knowledgeProposal.findUniqueOrThrow({
        where: { id: ctx.proposals[2]!.id },
      }),
    ).toMatchObject({ status: "PENDING_REVIEW" });
    expect(
      await prisma.memory.count({
        where: { knowledgeProposalId: ctx.proposals[2]!.id },
      }),
    ).toBe(0);
    expect(
      await prisma.auditRecord.count({
        where: {
          OR: [
            { action: KNOWLEDGE_PROPOSAL_APPROVED_AUDIT_ACTION },
            { action: MEMORY_CREATED_AUDIT_ACTION },
          ],
        },
      }),
    ).toBe(0);
  });

  it("enforces optimistic concurrency and terminal review conflicts for approve", async () => {
    const ctx = await createPendingContext({ proposalCount: 2 });
    const proposal = ctx.proposals[0]!;

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: new Date(proposal.updatedAt.getTime() - 1_000).toISOString(),
    }).expect(409);

    const [first, second] = await Promise.all([
      approve(ctx.brainId, proposal.id, {
        actorAccessToken: ctx.owner.accessToken,
        expectedUpdatedAt: proposal.updatedAt.toISOString(),
      }),
      approve(ctx.brainId, proposal.id, {
        actorAccessToken: ctx.owner.accessToken,
        expectedUpdatedAt: proposal.updatedAt.toISOString(),
      }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect(await prisma.memory.count({ where: { knowledgeProposalId: proposal.id } })).toBe(1);

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: (
        await prisma.knowledgeProposal.findUniqueOrThrow({ where: { id: proposal.id } })
      ).updatedAt.toISOString(),
    }).expect(409);

    await prisma.knowledgeProposal.update({
      where: { id: ctx.proposals[1]!.id },
      data: {
        status: "REJECTED",
        reviewedById: ctx.owner.id,
        reviewedAt: new Date(),
        rejectionReason: "already rejected",
      },
    });
    const rejected = await prisma.knowledgeProposal.findUniqueOrThrow({
      where: { id: ctx.proposals[1]!.id },
    });
    await approve(ctx.brainId, rejected.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: rejected.updatedAt.toISOString(),
    }).expect(409);
  });

  it("rejects invalid approve payloads", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;
    const expectedUpdatedAt = proposal.updatedAt.toISOString();

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      title: "   ",
    }).expect(400);

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      content: "   ",
    }).expect(400);

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      title: null,
    }).expect(400);

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      unexpected: true,
    }).expect(400);

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      actorUserId: ctx.owner.id,
    }).expect(400);
  });

  it("rejects approve and reject requests without authentication", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;

    await request(app.getHttpServer())
      .post(`/api/brains/${ctx.brainId}/knowledge-proposals/${proposal.id}/approve`)
      .send({ expectedUpdatedAt: proposal.updatedAt.toISOString() })
      .expect(401);

    await request(app.getHttpServer())
      .post(`/api/brains/${ctx.brainId}/knowledge-proposals/${proposal.id}/reject`)
      .send({
        expectedUpdatedAt: proposal.updatedAt.toISOString(),
        reason: "no auth",
      })
      .expect(401);
  });

  it("allows OWNER, ADMIN and EDITOR to reject; VIEWER denied", async () => {
    const ctx = await createPendingContext({ proposalCount: 3 });
    const admin = await createUser("reject-admin@example.com");
    const editor = await createUser("reject-editor@example.com");
    const viewer = await createUser("reject-viewer@example.com");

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

    await reject(ctx.brainId, ctx.proposals[0]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: ctx.proposals[0]!.updatedAt.toISOString(),
      reason: "  Not accurate  ",
    }).expect(200);

    await reject(ctx.brainId, ctx.proposals[1]!.id, {
      actorAccessToken: admin.accessToken,
      expectedUpdatedAt: ctx.proposals[1]!.updatedAt.toISOString(),
      reason: "Duplicate",
    }).expect(200);

    await reject(ctx.brainId, ctx.proposals[2]!.id, {
      actorAccessToken: editor.accessToken,
      expectedUpdatedAt: ctx.proposals[2]!.updatedAt.toISOString(),
      reason: "Out of scope",
    }).expect(200);

    const more = await createPendingContext({ proposalCount: 1 });
    await reject(more.brainId, more.proposals[0]!.id, {
      actorAccessToken: viewer.accessToken,
      expectedUpdatedAt: more.proposals[0]!.updatedAt.toISOString(),
      reason: "Nope",
    }).expect(403);
  });

  it("rejects PENDING_REVIEW without creating Memory and writes one audit", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;

    const response = await reject(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: proposal.updatedAt.toISOString(),
      reason: "  Incomplete evidence  ",
    }).expect(200);

    expect(response.body.proposal).toMatchObject({
      id: proposal.id,
      status: "REJECTED",
      reviewedById: ctx.owner.id,
      rejectionReason: "Incomplete evidence",
    });
    expect(typeof response.body.proposal.reviewedAt).toBe("string");
    expect(typeof response.body.proposal.updatedAt).toBe("string");

    expect(await prisma.memory.count({ where: { knowledgeProposalId: proposal.id } })).toBe(0);

    const audits = await prisma.auditRecord.findMany({
      where: {
        action: KNOWLEDGE_PROPOSAL_REJECTED_AUDIT_ACTION,
        resourceId: proposal.id,
      },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.metadata).toMatchObject({
      sourceId: ctx.sourceId,
      processingRunId: proposal.processingRunId,
    });
    const auditJson = JSON.stringify(audits[0]?.metadata);
    expect(auditJson).not.toContain("Incomplete evidence");
    expect(auditJson).not.toContain(proposal.content);
    expect(auditJson).not.toContain("Source body");
  });

  it("rolls back rejection when audit write fails", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const auditSpy = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced rejection audit failure"));

    await reject(ctx.brainId, ctx.proposals[0]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: ctx.proposals[0]!.updatedAt.toISOString(),
      reason: "Reject me",
    }).expect(500);
    auditSpy.mockRestore();

    expect(
      await prisma.knowledgeProposal.findUniqueOrThrow({
        where: { id: ctx.proposals[0]!.id },
      }),
    ).toMatchObject({ status: "PENDING_REVIEW" });
    expect(
      await prisma.auditRecord.count({
        where: { action: KNOWLEDGE_PROPOSAL_REJECTED_AUDIT_ACTION },
      }),
    ).toBe(0);
  });

  it("enforces optimistic concurrency and terminal conflicts for reject", async () => {
    const ctx = await createPendingContext({ proposalCount: 2 });
    const proposal = ctx.proposals[0]!;

    await reject(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: new Date(proposal.updatedAt.getTime() - 1_000).toISOString(),
      reason: "stale",
    }).expect(409);

    const [first, second] = await Promise.all([
      reject(ctx.brainId, proposal.id, {
        actorAccessToken: ctx.owner.accessToken,
        expectedUpdatedAt: proposal.updatedAt.toISOString(),
        reason: "first",
      }),
      reject(ctx.brainId, proposal.id, {
        actorAccessToken: ctx.owner.accessToken,
        expectedUpdatedAt: proposal.updatedAt.toISOString(),
        reason: "second",
      }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    await reject(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: (
        await prisma.knowledgeProposal.findUniqueOrThrow({ where: { id: proposal.id } })
      ).updatedAt.toISOString(),
      reason: "again",
    }).expect(409);

    await approve(ctx.brainId, ctx.proposals[1]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: ctx.proposals[1]!.updatedAt.toISOString(),
    }).expect(200);
    const approved = await prisma.knowledgeProposal.findUniqueOrThrow({
      where: { id: ctx.proposals[1]!.id },
    });
    await reject(ctx.brainId, approved.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: approved.updatedAt.toISOString(),
      reason: "too late",
    }).expect(409);
  });

  it("rejects invalid reject payloads", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const expectedUpdatedAt = ctx.proposals[0]!.updatedAt.toISOString();

    await reject(ctx.brainId, ctx.proposals[0]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      reason: "   ",
    }).expect(400);

    await reject(ctx.brainId, ctx.proposals[0]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      reason: "x".repeat(1001),
    }).expect(400);

    await reject(ctx.brainId, ctx.proposals[0]!.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt,
      reason: "ok",
      unexpected: true,
    }).expect(400);
  });

  it("produces exactly one terminal outcome when approve and reject race", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;
    const expectedUpdatedAt = proposal.updatedAt.toISOString();

    const [approveResult, rejectResult] = await Promise.all([
      approve(ctx.brainId, proposal.id, {
        actorAccessToken: ctx.owner.accessToken,
        expectedUpdatedAt,
      }),
      reject(ctx.brainId, proposal.id, {
        actorAccessToken: ctx.owner.accessToken,
        expectedUpdatedAt,
        reason: "race",
      }),
    ]);

    const statuses = [approveResult.status, rejectResult.status].sort();
    expect(statuses).toEqual([200, 409]);

    const persisted = await prisma.knowledgeProposal.findUniqueOrThrow({
      where: { id: proposal.id },
    });
    expect(["APPROVED", "REJECTED"]).toContain(persisted.status);

    if (persisted.status === "APPROVED") {
      expect(await prisma.memory.count({ where: { knowledgeProposalId: proposal.id } })).toBe(1);
    } else {
      expect(await prisma.memory.count({ where: { knowledgeProposalId: proposal.id } })).toBe(0);
    }
  });

  it("prevents multiple Memories per Proposal via unique constraint", async () => {
    const ctx = await createPendingContext({ proposalCount: 1 });
    const proposal = ctx.proposals[0]!;

    await approve(ctx.brainId, proposal.id, {
      actorAccessToken: ctx.owner.accessToken,
      expectedUpdatedAt: proposal.updatedAt.toISOString(),
    }).expect(200);

    await expect(
      prisma.memory.create({
        data: {
          organizationId: ctx.organizationId,
          brainId: ctx.brainId,
          sourceId: ctx.sourceId,
          knowledgeProposalId: proposal.id,
          type: "FACT",
          status: "ACTIVE",
          title: "Duplicate",
          content: "Should fail",
          createdById: ctx.owner.id,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    expect(await prisma.memory.count({ where: { knowledgeProposalId: proposal.id } })).toBe(1);
  });
});
