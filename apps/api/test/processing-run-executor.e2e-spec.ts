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
  PROCESSING_RUN_FAILED_AUDIT_ACTION,
  PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
} from "../src/modules/audit/application/audit-actions";
import { AuditWriter } from "../src/modules/audit/application/audit-writer";
import type { ProcessingEngine } from "../src/modules/knowledge/application/processing-execution/processing-engine";
import { PROCESSING_ENGINE } from "../src/modules/knowledge/application/processing-execution/processing-engine.token";
import type { ProcessSourceInput } from "../src/modules/knowledge/application/processing-execution/process-source.input";
import type { ProcessSourceResult } from "../src/modules/knowledge/application/processing-execution/process-source.result";
import {
  PROCESSING_EXECUTOR_CONFIG,
  type ProcessingExecutorConfig,
} from "../src/modules/knowledge/infrastructure/processing-execution/processing-executor.config";
import { ProcessingRunExecutor } from "../src/modules/knowledge/infrastructure/processing-execution/processing-run.executor";
import { ProcessingRunRepository } from "../src/modules/knowledge/infrastructure/processing-execution/processing-run.repository";
import { bearer, registerUser, resetDatabase } from "./test-utils";

class ControllableEngine implements ProcessingEngine {
  behavior: "success" | "fail" | "invalid" | "hang" = "success";
  hangGate: Promise<void> | null = null;
  lastInput: ProcessSourceInput | null = null;
  calls = 0;

  async process(input: ProcessSourceInput): Promise<ProcessSourceResult> {
    this.calls += 1;
    this.lastInput = input;

    if (this.behavior === "hang") {
      await (this.hangGate ?? new Promise(() => undefined));
      return { provider: "late-provider", model: "late-model", proposals: [] };
    }

    if (this.behavior === "fail") {
      throw new Error("Controlled engine failure with password=secret-value");
    }

    if (this.behavior === "invalid") {
      return { provider: "", model: "x" } as ProcessSourceResult;
    }

    return {
      provider: "fake-provider",
      model: "fake-model-v1",
      proposals: [],
    };
  }
}

describe("ProcessingRun Executor Foundation (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let outboxProcessor: OutboxProcessor;
  let repository: ProcessingRunRepository;
  let executor: ProcessingRunExecutor;
  let auditWriter: AuditWriter;
  let engine: ControllableEngine;

  const executorConfig: ProcessingExecutorConfig = {
    executorEnabled: false,
    pollIntervalMs: 1_000,
    batchSize: 5,
    leaseDurationMs: 180_000,
    executionTimeoutMs: 120_000,
  };

  beforeAll(async () => {
    engine = new ControllableEngine();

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
    repository = moduleFixture.get(ProcessingRunRepository);
    executor = moduleFixture.get(ProcessingRunExecutor);
    auditWriter = moduleFixture.get(AuditWriter);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    engine.behavior = "success";
    engine.hangGate = null;
    engine.lastInput = null;
    engine.calls = 0;
    executorConfig.batchSize = 5;
    executorConfig.executionTimeoutMs = 120_000;
    executorConfig.leaseDurationMs = 180_000;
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
      .send({ name: "Executor Org" })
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

  async function submitAndCreatePendingRun(ownerAccessToken: string) {
    const { brainId, organizationId } =
      await createOrganizationWithCompanyBrain(ownerAccessToken);

    const source = await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(ownerAccessToken))
      .send({
        title: "Executor source",
        content: "Source content for processing executor tests",
      })
      .expect(201);

    await outboxProcessor.processBatch();

    const run = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: source.body.id },
    });

    expect(run.status).toBe("PENDING");

    return {
      organizationId,
      brainId,
      sourceId: source.body.id as string,
      run,
    };
  }

  it("does not start a background interval when the executor is disabled", () => {
    expect(executor.isPolling).toBe(false);
  });

  it("claims a PENDING run atomically into RUNNING with lease metadata", async () => {
    const owner = await createUser("claim-owner@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    const claimed = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "worker-a",
    });

    expect(claimed).toHaveLength(1);
    expect(claimed[0]).toMatchObject({
      id: run.id,
      status: "RUNNING",
      previousStatus: "PENDING",
      attemptNumber: 1,
    });
    expect(claimed[0]?.executionToken).toMatch(
      /^[0-9a-f-]{36}$/i,
    );
    expect(claimed[0]?.startedAt).toBeInstanceOf(Date);

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted).toMatchObject({
      status: "RUNNING",
      lockedBy: "worker-a",
      executionToken: claimed[0]?.executionToken,
    });
    expect(persisted.lockedAt).not.toBeNull();
    expect(persisted.leaseExpiresAt).not.toBeNull();
    expect(persisted.startedAt).not.toBeNull();
  });

  it("prevents two claimers from claiming the same run concurrently", async () => {
    const owner = await createUser("concurrent-claim@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    const [first, second] = await Promise.all([
      repository.claimBatch({
        batchSize: 5,
        leaseDurationMs: executorConfig.leaseDurationMs,
        workerId: "worker-1",
      }),
      repository.claimBatch({
        batchSize: 5,
        leaseDurationMs: executorConfig.leaseDurationMs,
        workerId: "worker-2",
      }),
    ]);

    const claimedIds = [...first, ...second].map((item) => item.id);
    expect(claimedIds).toEqual([run.id]);
    expect(first.length + second.length).toBe(1);
  });

  it("respects sequential batch size", async () => {
    const owner = await createUser("batch-size@example.com");
    const { brainId } = await createOrganizationWithCompanyBrain(
      owner.accessToken,
    );

    for (let index = 0; index < 7; index += 1) {
      await request(app.getHttpServer())
        .post(`/api/brains/${brainId}/sources`)
        .set(bearer(owner.accessToken))
        .send({
          content: `Batch source ${index}`,
        })
        .expect(201);
    }

    await outboxProcessor.processBatch();
    expect(await prisma.processingRun.count({ where: { status: "PENDING" } })).toBe(
      7,
    );

    const claimed = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "batch-worker",
    });

    expect(claimed).toHaveLength(5);
    expect(
      await prisma.processingRun.count({ where: { status: "RUNNING" } }),
    ).toBe(5);
    expect(
      await prisma.processingRun.count({ where: { status: "PENDING" } }),
    ).toBe(2);
  });

  it("does not reclaim a non-stale RUNNING run", async () => {
    const owner = await createUser("non-stale@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "owner-worker",
    });

    const claimed = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "other-worker",
    });

    expect(claimed).toHaveLength(0);

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted.lockedBy).toBe("owner-worker");
  });

  it("reclaims a stale RUNNING run while preserving startedAt and attemptNumber", async () => {
    const owner = await createUser("stale-reclaim@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    const [original] = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "stale-owner",
    });

    const originalStartedAt = original?.startedAt;
    const originalToken = original?.executionToken;

    await prisma.processingRun.update({
      where: { id: run.id },
      data: {
        leaseExpiresAt: new Date(Date.now() - 1_000),
      },
    });

    const [reclaimed] = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "reclaimer",
    });

    expect(reclaimed).toMatchObject({
      id: run.id,
      previousStatus: "RUNNING",
      attemptNumber: 1,
    });
    expect(reclaimed?.startedAt.getTime()).toBe(originalStartedAt?.getTime());
    expect(reclaimed?.executionToken).not.toBe(originalToken);

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted).toMatchObject({
      status: "RUNNING",
      lockedBy: "reclaimer",
      attemptNumber: 1,
      executionToken: reclaimed?.executionToken,
    });
    expect(persisted.startedAt?.getTime()).toBe(originalStartedAt?.getTime());
  });

  it("transitions to SUCCEEDED with provider/model, cleared lease fields, and success audit", async () => {
    const owner = await createUser("success-owner@example.com");
    const { run, organizationId, brainId, sourceId } =
      await submitAndCreatePendingRun(owner.accessToken);

    await executor.processBatch();

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted).toMatchObject({
      status: "SUCCEEDED",
      provider: "fake-provider",
      model: "fake-model-v1",
      lockedAt: null,
      lockedBy: null,
      leaseExpiresAt: null,
      executionToken: null,
      errorCode: null,
      errorMessage: null,
    });
    expect(persisted.completedAt).not.toBeNull();
    expect(persisted.startedAt).not.toBeNull();

    const audits = await prisma.auditRecord.findMany({
      where: {
        action: PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
        resourceId: run.id,
      },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorType: "SYSTEM",
      organizationId,
      brainId,
      outcome: "SUCCESS",
      metadata: {
        sourceId,
        attemptNumber: 1,
        provider: "fake-provider",
        model: "fake-model-v1",
        proposalCount: 0,
      },
    });
  });

  it("transitions to FAILED with stable code, sanitized message, and failure audit", async () => {
    const owner = await createUser("fail-owner@example.com");
    const { run, organizationId, sourceId } =
      await submitAndCreatePendingRun(owner.accessToken);

    engine.behavior = "fail";
    await executor.processBatch();

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted).toMatchObject({
      status: "FAILED",
      errorCode: "PROCESSING_ENGINE_ERROR",
      provider: null,
      model: null,
      lockedAt: null,
      lockedBy: null,
      leaseExpiresAt: null,
      executionToken: null,
    });
    expect(persisted.errorMessage).toContain("Controlled engine failure");
    expect(persisted.errorMessage).toContain("password=[redacted]");
    expect(persisted.errorMessage).not.toContain("secret-value");
    expect(persisted.failedAt).not.toBeNull();
    expect(persisted.completedAt).toBeNull();

    const audits = await prisma.auditRecord.findMany({
      where: {
        action: PROCESSING_RUN_FAILED_AUDIT_ACTION,
        resourceId: run.id,
      },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorType: "SYSTEM",
      organizationId,
      outcome: "FAILURE",
      metadata: {
        sourceId,
        attemptNumber: 1,
        errorCode: "PROCESSING_ENGINE_ERROR",
      },
    });
    expect(audits[0]?.metadata).not.toHaveProperty("errorMessage");

    expect(
      await prisma.processingRun.count({
        where: { sourceId, status: "PENDING" },
      }),
    ).toBe(0);
  });

  it("times out with PROCESSING_TIMEOUT", async () => {
    const owner = await createUser("timeout-owner@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    engine.behavior = "hang";
    executorConfig.executionTimeoutMs = 50;

    await executor.processBatch();

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted.status).toBe("FAILED");
    expect(persisted.errorCode).toBe("PROCESSING_TIMEOUT");
  });

  it("fails invalid engine results with INVALID_PROCESSING_RESULT", async () => {
    const owner = await createUser("invalid-result@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    engine.behavior = "invalid";
    await executor.processBatch();

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted.status).toBe("FAILED");
    expect(persisted.errorCode).toBe("INVALID_PROCESSING_RESULT");
  });

  it("fails missing, archived, and scope-mismatched sources/brains", async () => {
    const owner = await createUser("validation-owner@example.com");
    const { run, sourceId } = await submitAndCreatePendingRun(owner.accessToken);

    const sourceSpy = jest
      .spyOn(prisma.source, "findUnique")
      .mockResolvedValueOnce(null);
    await executor.processBatch();
    sourceSpy.mockRestore();

    let persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted.errorCode).toBe("SOURCE_NOT_FOUND");
    expect(persisted.status).toBe("FAILED");

    await resetDatabase(prisma);
    const second = await submitAndCreatePendingRun(
      (await createUser("archived-source@example.com")).accessToken,
    );
    await prisma.source.update({
      where: { id: second.sourceId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    await executor.processBatch();
    persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: second.run.id },
    });
    expect(persisted.errorCode).toBe("SOURCE_NOT_ACTIVE");

    await resetDatabase(prisma);
    const thirdOwner = await createUser("archived-brain@example.com");
    const third = await submitAndCreatePendingRun(thirdOwner.accessToken);
    await prisma.brain.update({
      where: { id: third.brainId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    await executor.processBatch();
    persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: third.run.id },
    });
    expect(persisted.errorCode).toBe("BRAIN_NOT_ACTIVE");

    await resetDatabase(prisma);
    const fourthOwner = await createUser("scope-mismatch@example.com");
    const fourth = await submitAndCreatePendingRun(fourthOwner.accessToken);
    const fourthOther = await createOrganizationWithCompanyBrain(
      (await createUser("scope-other@example.com")).accessToken,
    );
    await prisma.processingRun.update({
      where: { id: fourth.run.id },
      data: { brainId: fourthOther.brainId },
    });
    await executor.processBatch();
    persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: fourth.run.id },
    });
    expect(persisted.errorCode).toBe("SOURCE_SCOPE_MISMATCH");

    void sourceId;
  });

  it("prevents an old worker from finalizing after the execution token changes", async () => {
    const owner = await createUser("fencing-owner@example.com");
    const { run, organizationId, sourceId } =
      await submitAndCreatePendingRun(owner.accessToken);

    const [claimed] = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "old-worker",
    });

    await prisma.processingRun.update({
      where: { id: run.id },
      data: {
        leaseExpiresAt: new Date(Date.now() - 1_000),
      },
    });

    const [reclaimed] = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "new-worker",
    });

    const finalized = await repository.finalizeSuccess({
      runId: run.id,
      executionToken: claimed!.executionToken,
      sourceId,
      brainId: run.brainId,
      organizationId,
      attemptNumber: 1,
      result: { provider: "stale", model: "stale" },
    });

    expect(finalized).toBe(false);

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted.status).toBe("RUNNING");
    expect(persisted.executionToken).toBe(reclaimed?.executionToken);
    expect(
      await prisma.auditRecord.count({
        where: {
          action: PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
          resourceId: run.id,
        },
      }),
    ).toBe(0);
  });

  it("rolls back terminal transition when audit write fails", async () => {
    const owner = await createUser("audit-fail@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    const auditSpy = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced audit failure"));

    await expect(executor.processBatch()).rejects.toThrow(/Forced audit failure/);
    auditSpy.mockRestore();

    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted.status).toBe("RUNNING");
    expect(
      await prisma.auditRecord.count({
        where: {
          OR: [
            { action: PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION },
            { action: PROCESSING_RUN_FAILED_AUDIT_ACTION },
          ],
          resourceId: run.id,
        },
      }),
    ).toBe(0);
  });

  it("writes no audit when status update fails", async () => {
    const owner = await createUser("status-fail@example.com");
    const { run } = await submitAndCreatePendingRun(owner.accessToken);

    const writeSpy = jest.spyOn(auditWriter, "write");
    const originalTransaction = prisma.$transaction.bind(prisma);
    const transactionSpy = jest
      .spyOn(prisma, "$transaction")
      .mockImplementation(((
        input: Parameters<PrismaService["$transaction"]>[0],
        options?: Parameters<PrismaService["$transaction"]>[1],
      ) => {
        if (typeof input === "function") {
          return originalTransaction(async (tx) => {
            Object.defineProperty(tx.processingRun, "updateMany", {
              configurable: true,
              value: async () => {
                throw new Error("Forced status-update failure");
              },
            });
            return input(tx);
          }, options);
        }

        return originalTransaction(input as never, options);
      }) as typeof prisma.$transaction);

    await expect(executor.processBatch()).rejects.toThrow(
      /Forced status-update failure/,
    );
    transactionSpy.mockRestore();
    writeSpy.mockRestore();

    expect(writeSpy).not.toHaveBeenCalled();
    const persisted = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persisted.status).toBe("RUNNING");
  });

  it("avoids overlapping polling cycles", async () => {
    const owner = await createUser("overlap-owner@example.com");
    await submitAndCreatePendingRun(owner.accessToken);

    let release!: () => void;
    engine.behavior = "hang";
    engine.hangGate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const first = executor.pollOnce();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const second = executor.pollOnce();
    await second;
    expect(engine.calls).toBe(1);

    release();
    await first;
  });

  it("fails startup clearly when enabled without a Gemini API key", async () => {
    const enabledConfig: ProcessingExecutorConfig = {
      ...executorConfig,
      executorEnabled: true,
    };

    await expect(
      Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(PROCESSING_EXECUTOR_CONFIG)
        .useValue(enabledConfig)
        .compile(),
    ).rejects.toThrow(/GEMINI_API_KEY is required/);
  });
});
