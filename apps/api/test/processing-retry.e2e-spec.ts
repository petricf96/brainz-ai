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
import { PROCESSING_RUN_RETRIED_AUDIT_ACTION } from "../src/modules/audit/application/audit-actions";
import { AuditWriter } from "../src/modules/audit/application/audit-writer";
import { ProcessingRetryRepository } from "../src/modules/knowledge/application/processing-runs/processing-retry.repository";
import { PROCESSING_ENGINE } from "../src/modules/knowledge/application/processing-execution/processing-engine.token";
import type { ProcessingEngine } from "../src/modules/knowledge/application/processing-execution/processing-engine";
import type { ProcessSourceResult } from "../src/modules/knowledge/application/processing-execution/process-source.result";
import {
  PROCESSING_EXECUTOR_CONFIG,
  type ProcessingExecutorConfig,
} from "../src/modules/knowledge/infrastructure/processing-execution/processing-executor.config";
import { ProcessingRunExecutor } from "../src/modules/knowledge/infrastructure/processing-execution/processing-run.executor";
import { ProcessingRunRepository } from "../src/modules/knowledge/infrastructure/processing-execution/processing-run.repository";
import { bearer, registerUser, resetDatabase } from "./test-utils";

class FixedProposalEngine implements ProcessingEngine {
  result: ProcessSourceResult = {
    provider: "gemini",
    model: "gemini-3-flash-preview",
    proposals: [
      {
        type: "FACT",
        title: "Fact",
        content: "Processed fact",
        confidence: 0.8,
      },
    ],
  };

  error: Error | null = null;
  processCalls = 0;

  async process(): Promise<ProcessSourceResult> {
    this.processCalls += 1;
    if (this.error) {
      throw this.error;
    }
    return this.result;
  }
}

describe("Manual Processing Retry Command (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let outboxProcessor: OutboxProcessor;
  let executor: ProcessingRunExecutor;
  let claimRepository: ProcessingRunRepository;
  let auditWriter: AuditWriter;
  let retryRepository: ProcessingRetryRepository;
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
    claimRepository = moduleFixture.get(ProcessingRunRepository);
    auditWriter = moduleFixture.get(AuditWriter);
    retryRepository = moduleFixture.get(ProcessingRetryRepository);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    engine.error = null;
    engine.processCalls = 0;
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
    name = "Retry Org",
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

  async function createFailedRun(options?: {
    ownerEmail?: string;
    status?: "FAILED" | "CANCELLED";
  }) {
    const owner = await createUser(
      options?.ownerEmail ?? `owner-${Date.now()}-${Math.random()}@example.com`,
    );
    const { organizationId, brainId } = await createOrgWithBrain(
      owner.accessToken,
    );

    const source = await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(owner.accessToken))
      .send({
        title: "Retry source",
        content: "Source evidence for retry.",
      })
      .expect(201);

    await outboxProcessor.processBatch();
    engine.error = new Error("forced processing failure");
    await executor.processBatch();
    engine.error = null;

    const run = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: source.body.id },
    });

    if (options?.status === "CANCELLED") {
      await prisma.processingRun.update({
        where: { id: run.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          failedAt: null,
          errorCode: null,
          errorMessage: null,
        },
      });
    }

    const refreshed = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });

    return {
      owner,
      organizationId,
      brainId,
      sourceId: source.body.id as string,
      run: refreshed,
    };
  }

  function retry(
    brainId: string,
    sourceId: string,
    processingRunId: string,
    actorAccessToken: string,
  ) {
    return request(app.getHttpServer())
      .post(
        `/api/brains/${brainId}/sources/${sourceId}/processing-runs/${processingRunId}/retry`,
      )
      .set(bearer(actorAccessToken));
  }

  it("allows OWNER, ADMIN and EDITOR; denies VIEWER and unrelated users", async () => {
    const ctx = await createFailedRun();
    const admin = await createUser("retry-admin@example.com");
    const editor = await createUser("retry-editor@example.com");
    const viewer = await createUser("retry-viewer@example.com");
    const orgMember = await createUser("retry-member@example.com");
    const stranger = await createUser("retry-stranger@example.com");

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

    const ownerRetry = await retry(
      ctx.brainId,
      ctx.sourceId,
      ctx.run.id,
      ctx.owner.accessToken,
    ).expect(201);
    expect(ownerRetry.body.processingRun.attemptNumber).toBe(2);

    await prisma.processingRun.update({
      where: { id: ownerRetry.body.processingRun.id },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        errorCode: "X",
      },
    });
    await retry(ctx.brainId, ctx.sourceId, ownerRetry.body.processingRun.id, admin.accessToken).expect(
      201,
    );

    const latest = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: ctx.sourceId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    await prisma.processingRun.update({
      where: { id: latest.id },
      data: { status: "FAILED", failedAt: new Date(), errorCode: "Y" },
    });
    await retry(ctx.brainId, ctx.sourceId, latest.id, editor.accessToken).expect(201);

    const next = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: ctx.sourceId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    await prisma.processingRun.update({
      where: { id: next.id },
      data: { status: "FAILED", failedAt: new Date(), errorCode: "Z" },
    });

    await retry(ctx.brainId, ctx.sourceId, next.id, viewer.accessToken).expect(403);
    await retry(ctx.brainId, ctx.sourceId, next.id, orgMember.accessToken).expect(403);
    await retry(ctx.brainId, ctx.sourceId, next.id, stranger.accessToken).expect(403);
  });

  it("returns 404/409 for missing scope and archived Brain", async () => {
    const ctx = await createFailedRun();
    const other = await createFailedRun({
      ownerEmail: "other-retry@example.com",
    });

    await retry(
      "00000000-0000-4000-8000-000000000099",
      ctx.sourceId,
      ctx.run.id,
      ctx.owner.accessToken,
    ).expect(404);

    await retry(
      ctx.brainId,
      "00000000-0000-4000-8000-000000000088",
      ctx.run.id,
      ctx.owner.accessToken,
    ).expect(404);

    await retry(
      ctx.brainId,
      other.sourceId,
      ctx.run.id,
      ctx.owner.accessToken,
    ).expect(404);

    await retry(
      ctx.brainId,
      ctx.sourceId,
      "00000000-0000-4000-8000-000000000077",
      ctx.owner.accessToken,
    ).expect(404);

    await retry(
      ctx.brainId,
      ctx.sourceId,
      other.run.id,
      ctx.owner.accessToken,
    ).expect(404);

    await prisma.brain.update({
      where: { id: ctx.brainId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    await retry(ctx.brainId, ctx.sourceId, ctx.run.id, ctx.owner.accessToken).expect(
      409,
    );
  });

  it("retries latest FAILED and CANCELLED runs and rejects ineligible states", async () => {
    const failed = await createFailedRun();
    const cancelled = await createFailedRun({
      ownerEmail: "cancelled@example.com",
      status: "CANCELLED",
    });

    await retry(
      failed.brainId,
      failed.sourceId,
      failed.run.id,
      failed.owner.accessToken,
    ).expect(201);
    await retry(
      cancelled.brainId,
      cancelled.sourceId,
      cancelled.run.id,
      cancelled.owner.accessToken,
    ).expect(201);

    const pendingCtx = await createFailedRun({
      ownerEmail: "pending@example.com",
    });
    await retry(
      pendingCtx.brainId,
      pendingCtx.sourceId,
      pendingCtx.run.id,
      pendingCtx.owner.accessToken,
    ).expect(201);
    const pendingRun = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: pendingCtx.sourceId, status: "PENDING" },
    });
    await retry(
      pendingCtx.brainId,
      pendingCtx.sourceId,
      pendingRun.id,
      pendingCtx.owner.accessToken,
    ).expect(409);

    const runningCtx = await createFailedRun({
      ownerEmail: "running@example.com",
    });
    await prisma.processingRun.update({
      where: { id: runningCtx.run.id },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        errorCode: null,
        errorMessage: null,
        failedAt: null,
      },
    });
    await retry(
      runningCtx.brainId,
      runningCtx.sourceId,
      runningCtx.run.id,
      runningCtx.owner.accessToken,
    ).expect(409);

    const succeededCtx = await createFailedRun({
      ownerEmail: "succeeded@example.com",
    });
    await prisma.processingRun.update({
      where: { id: succeededCtx.run.id },
      data: {
        status: "SUCCEEDED",
        completedAt: new Date(),
        errorCode: null,
        errorMessage: null,
        failedAt: null,
      },
    });
    await retry(
      succeededCtx.brainId,
      succeededCtx.sourceId,
      succeededCtx.run.id,
      succeededCtx.owner.accessToken,
    ).expect(409);

    const historical = await createFailedRun({
      ownerEmail: "historical@example.com",
    });
    const older = historical.run;
    await prisma.processingRun.create({
      data: {
        sourceId: historical.sourceId,
        brainId: historical.brainId,
        status: "FAILED",
        trigger: "MANUAL_RETRY",
        attemptNumber: 2,
        errorCode: "NEWER",
        failedAt: new Date(),
        createdAt: new Date(Date.now() + 1_000),
      },
    });
    await retry(
      historical.brainId,
      historical.sourceId,
      older.id,
      historical.owner.accessToken,
    ).expect(409);

    await prisma.processingRun.create({
      data: {
        sourceId: historical.sourceId,
        brainId: historical.brainId,
        status: "SUCCEEDED",
        trigger: "MANUAL_RETRY",
        attemptNumber: 3,
        completedAt: new Date(),
        createdAt: new Date(Date.now() + 2_000),
      },
    });
    await retry(
      historical.brainId,
      historical.sourceId,
      older.id,
      historical.owner.accessToken,
    ).expect(409);
  });

  it("creates a clean MANUAL_RETRY PENDING run without mutating the previous run", async () => {
    const ctx = await createFailedRun();
    const before = await prisma.processingRun.findUniqueOrThrow({
      where: { id: ctx.run.id },
    });
    const outboxBefore = await prisma.outboxMessage.count();
    const processCallsBefore = engine.processCalls;

    const response = await retry(
      ctx.brainId,
      ctx.sourceId,
      ctx.run.id,
      ctx.owner.accessToken,
    ).expect(201);

    expect(response.body.processingRun).toMatchObject({
      sourceId: ctx.sourceId,
      status: "PENDING",
      trigger: "MANUAL_RETRY",
      attemptNumber: 2,
    });
    expect(response.body.processingRun.id).not.toBe(ctx.run.id);
    expect(typeof response.body.processingRun.createdAt).toBe("string");

    const created = await prisma.processingRun.findUniqueOrThrow({
      where: { id: response.body.processingRun.id },
    });
    expect(created).toMatchObject({
      brainId: ctx.brainId,
      sourceId: ctx.sourceId,
      status: "PENDING",
      trigger: "MANUAL_RETRY",
      attemptNumber: 2,
      provider: null,
      model: null,
      errorCode: null,
      errorMessage: null,
      startedAt: null,
      completedAt: null,
      failedAt: null,
      lockedAt: null,
      lockedBy: null,
      leaseExpiresAt: null,
      executionToken: null,
      requestedById: ctx.owner.id,
    });

    const after = await prisma.processingRun.findUniqueOrThrow({
      where: { id: ctx.run.id },
    });
    expect(after.status).toBe(before.status);
    expect(after.errorCode).toBe(before.errorCode);
    expect(after.errorMessage).toBe(before.errorMessage);
    expect(after.attemptNumber).toBe(before.attemptNumber);
    expect(after.updatedAt.toISOString()).toBe(before.updatedAt.toISOString());

    expect(await prisma.outboxMessage.count()).toBe(outboxBefore);
    expect(engine.processCalls).toBe(processCallsBefore);

    const audits = await prisma.auditRecord.findMany({
      where: {
        action: PROCESSING_RUN_RETRIED_AUDIT_ACTION,
        resourceId: created.id,
      },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.metadata).toMatchObject({
      sourceId: ctx.sourceId,
      previousProcessingRunId: ctx.run.id,
      previousStatus: "FAILED",
      attemptNumber: 2,
    });
    const auditJson = JSON.stringify(audits[0]?.metadata);
    expect(auditJson).not.toContain("Source evidence");
    expect(auditJson).not.toContain(before.errorMessage ?? "___");

    const list = await request(app.getHttpServer())
      .get(`/api/brains/${ctx.brainId}/sources`)
      .set(bearer(ctx.owner.accessToken))
      .expect(200);
    const item = list.body.items.find(
      (entry: { id: string }) => entry.id === ctx.sourceId,
    );
    expect(item.processing).toMatchObject({
      latestRunId: created.id,
      status: "PENDING",
      trigger: "MANUAL_RETRY",
      attemptNumber: 2,
    });

    const history = await request(app.getHttpServer())
      .get(`/api/brains/${ctx.brainId}/sources/${ctx.sourceId}/processing-runs`)
      .set(bearer(ctx.owner.accessToken))
      .expect(200);
    expect(history.body.items.map((entry: { id: string }) => entry.id)).toEqual(
      expect.arrayContaining([ctx.run.id, created.id]),
    );

    const claimed = await claimRepository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "retry-worker",
    });
    expect(claimed.some((item) => item.id === created.id)).toBe(true);
  });

  it("rolls back when audit or create fails and maps concurrency conflicts", async () => {
    const auditFailCtx = await createFailedRun({
      ownerEmail: "audit-fail@example.com",
    });
    const auditSpy = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced audit failure"));
    await retry(
      auditFailCtx.brainId,
      auditFailCtx.sourceId,
      auditFailCtx.run.id,
      auditFailCtx.owner.accessToken,
    ).expect(500);
    auditSpy.mockRestore();
    expect(
      await prisma.processingRun.count({
        where: { sourceId: auditFailCtx.sourceId },
      }),
    ).toBe(1);
    expect(
      await prisma.auditRecord.count({
        where: { action: PROCESSING_RUN_RETRIED_AUDIT_ACTION },
      }),
    ).toBe(0);

    const createFailCtx = await createFailedRun({
      ownerEmail: "create-fail@example.com",
    });
    const originalTransaction = prisma.$transaction.bind(prisma);
    const createSpy = jest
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
                throw new Error("Forced ProcessingRun create failure");
              },
            });
            return input(tx);
          }, options);
        }
        return originalTransaction(input as never, options);
      }) as typeof prisma.$transaction);
    await retry(
      createFailCtx.brainId,
      createFailCtx.sourceId,
      createFailCtx.run.id,
      createFailCtx.owner.accessToken,
    ).expect(500);
    createSpy.mockRestore();
    expect(
      await prisma.auditRecord.count({
        where: { action: PROCESSING_RUN_RETRIED_AUDIT_ACTION },
      }),
    ).toBe(0);

    const concurrent = await createFailedRun({
      ownerEmail: "concurrent@example.com",
    });
    const [first, second] = await Promise.all([
      retry(
        concurrent.brainId,
        concurrent.sourceId,
        concurrent.run.id,
        concurrent.owner.accessToken,
      ),
      retry(
        concurrent.brainId,
        concurrent.sourceId,
        concurrent.run.id,
        concurrent.owner.accessToken,
      ),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect(
      await prisma.processingRun.count({
        where: { sourceId: concurrent.sourceId },
      }),
    ).toBe(2);
    expect(
      await prisma.auditRecord.count({
        where: {
          action: PROCESSING_RUN_RETRIED_AUDIT_ACTION,
          organizationId: concurrent.organizationId,
        },
      }),
    ).toBe(1);

    const success = [first, second].find((item) => item.status === 201)!;
    await retry(
      concurrent.brainId,
      concurrent.sourceId,
      success.body.processingRun.id,
      concurrent.owner.accessToken,
    ).expect(409);

    const constraintCtx = await createFailedRun({
      ownerEmail: "constraint@example.com",
    });
    const countSpy = jest
      .spyOn(retryRepository, "countActiveProcessingRuns")
      .mockResolvedValue(0);
    await prisma.processingRun.create({
      data: {
        sourceId: constraintCtx.sourceId,
        brainId: constraintCtx.brainId,
        status: "PENDING",
        trigger: "MANUAL_RETRY",
        attemptNumber: 99,
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
      },
    });
    await retry(
      constraintCtx.brainId,
      constraintCtx.sourceId,
      constraintCtx.run.id,
      constraintCtx.owner.accessToken,
    ).expect(409);
    countSpy.mockRestore();

    const attemptCtx = await createFailedRun({
      ownerEmail: "attempt-conflict@example.com",
    });
    const maxSpy = jest
      .spyOn(retryRepository, "getMaxAttemptNumber")
      .mockResolvedValue(0);
    await retry(
      attemptCtx.brainId,
      attemptCtx.sourceId,
      attemptCtx.run.id,
      attemptCtx.owner.accessToken,
    ).expect(409);
    maxSpy.mockRestore();
  });

  it("rejects retry without authentication and ignores any request body", async () => {
    const ctx = await createFailedRun({ ownerEmail: "invalid-body@example.com" });

    await request(app.getHttpServer())
      .post(
        `/api/brains/${ctx.brainId}/sources/${ctx.sourceId}/processing-runs/${ctx.run.id}/retry`,
      )
      .expect(401);

    await request(app.getHttpServer())
      .post(
        `/api/brains/${ctx.brainId}/sources/${ctx.sourceId}/processing-runs/${ctx.run.id}/retry`,
      )
      .set(bearer(ctx.owner.accessToken))
      .send({ unexpected: true, actorUserId: ctx.owner.id })
      .expect(201);
  });
});
