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
import { PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION } from "../src/modules/audit/application/audit-actions";
import { AuditWriter } from "../src/modules/audit/application/audit-writer";
import type { ProcessingEngine } from "../src/modules/knowledge/application/processing-execution/processing-engine";
import { PROCESSING_ENGINE } from "../src/modules/knowledge/application/processing-execution/processing-engine.token";
import type { ProcessSourceInput } from "../src/modules/knowledge/application/processing-execution/process-source.input";
import type { ProcessSourceResult } from "../src/modules/knowledge/application/processing-execution/process-source.result";
import {
  InvalidProcessingResultError,
  ProcessingEngineMappedError,
  GEMINI_PROVIDER_ERROR,
} from "../src/modules/knowledge/application/processing-execution/processing-execution.errors";
import {
  PROCESSING_EXECUTOR_CONFIG,
  type ProcessingExecutorConfig,
} from "../src/modules/knowledge/infrastructure/processing-execution/processing-executor.config";
import { ProcessingRunExecutor } from "../src/modules/knowledge/infrastructure/processing-execution/processing-run.executor";
import { ProcessingRunRepository } from "../src/modules/knowledge/infrastructure/processing-execution/processing-run.repository";
import { bearer, registerUser, resetDatabase } from "./test-utils";

class ProposalEngine implements ProcessingEngine {
  result: ProcessSourceResult = {
    provider: "gemini",
    model: "gemini-3-flash-preview",
    proposals: [
      {
        type: "FACT",
        title: "Database",
        content: "The API uses PostgreSQL as its primary database.",
        confidence: 0.91,
      },
      {
        type: "DECISION",
        title: "Architecture",
        content: "The team decided to use a modular monolith.",
        confidence: 1,
      },
      {
        type: "PROCEDURE",
        title: "Deploy",
        content: "Run migration checks before starting the new container.",
        confidence: null,
      },
    ],
  };
  error: unknown = null;
  calls = 0;

  async process(_input: ProcessSourceInput): Promise<ProcessSourceResult> {
    this.calls += 1;
    if (this.error) {
      throw this.error;
    }
    return this.result;
  }
}

describe("KnowledgeProposal persistence (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let outboxProcessor: OutboxProcessor;
  let repository: ProcessingRunRepository;
  let executor: ProcessingRunExecutor;
  let auditWriter: AuditWriter;
  let engine: ProposalEngine;

  const executorConfig: ProcessingExecutorConfig = {
    executorEnabled: false,
    pollIntervalMs: 1_000,
    batchSize: 5,
    leaseDurationMs: 180_000,
    executionTimeoutMs: 120_000,
  };

  beforeAll(async () => {
    engine = new ProposalEngine();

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
    engine.error = null;
    engine.calls = 0;
    engine.result = {
      provider: "gemini",
      model: "gemini-3-flash-preview",
      proposals: [
        {
          type: "FACT",
          title: "Database",
          content: "The API uses PostgreSQL as its primary database.",
          confidence: 0.91,
        },
        {
          type: "DECISION",
          title: "Architecture",
          content: "The team decided to use a modular monolith.",
          confidence: 1,
        },
        {
          type: "PROCEDURE",
          title: "Deploy",
          content: "Run migration checks before starting the new container.",
          confidence: null,
        },
      ],
    };
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await app.close();
  });

  async function createPendingRun() {
    const owner = await registerUser(app, {
      email: `proposal-${Date.now()}-${Math.random()}@example.com`,
      displayName: "Proposal Owner",
    });

    const organization = await request(app.getHttpServer())
      .post("/api/organizations")
      .set(bearer(owner.accessToken))
      .send({ name: "Proposal Org" })
      .expect(201);

    await outboxProcessor.processBatch();
    const brain = await prisma.brain.findFirstOrThrow({
      where: { organizationId: organization.body.id },
    });

    const source = await request(app.getHttpServer())
      .post(`/api/brains/${brain.id}/sources`)
      .set(bearer(owner.accessToken))
      .send({
        content:
          "The API uses PostgreSQL. The team decided to use a modular monolith. Run migrations before deploy.",
      })
      .expect(201);

    await outboxProcessor.processBatch();
    const run = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: source.body.id },
    });

    return {
      organizationId: organization.body.id as string,
      brainId: brain.id,
      sourceId: source.body.id as string,
      run,
    };
  }

  it("persists PENDING_REVIEW proposals atomically with SUCCEEDED and audit", async () => {
    const { run, organizationId, brainId, sourceId } = await createPendingRun();

    await executor.processBatch();

    const persistedRun = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(persistedRun).toMatchObject({
      status: "SUCCEEDED",
      provider: "gemini",
      model: "gemini-3-flash-preview",
    });

    const proposals = await prisma.knowledgeProposal.findMany({
      where: { processingRunId: run.id },
      orderBy: { ordinal: "asc" },
    });
    expect(proposals).toHaveLength(3);
    expect(proposals.map((item) => item.ordinal)).toEqual([0, 1, 2]);
    expect(proposals.every((item) => item.status === "PENDING_REVIEW")).toBe(
      true,
    );
    expect(proposals.every((item) => item.organizationId === organizationId)).toBe(
      true,
    );
    expect(proposals.every((item) => item.brainId === brainId)).toBe(true);
    expect(proposals.every((item) => item.sourceId === sourceId)).toBe(true);
    expect(proposals.every((item) => item.reviewedById === null)).toBe(true);
    expect(proposals[0]?.type).toBe("FACT");
    expect(proposals[1]?.type).toBe("DECISION");
    expect(proposals[2]?.type).toBe("PROCEDURE");
    expect(Number(proposals[0]?.confidence)).toBeCloseTo(0.91);
    expect(proposals[2]?.confidence).toBeNull();

    const audit = await prisma.auditRecord.findFirstOrThrow({
      where: {
        action: PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
        resourceId: run.id,
      },
    });
    expect(audit.metadata).toMatchObject({
      proposalCount: 3,
      provider: "gemini",
      model: "gemini-3-flash-preview",
    });
    expect(JSON.stringify(audit.metadata)).not.toContain("PostgreSQL");
  });

  it("treats empty proposals as successful with proposalCount 0", async () => {
    const { run } = await createPendingRun();
    engine.result = {
      provider: "gemini",
      model: "gemini-3-flash-preview",
      proposals: [],
    };

    await executor.processBatch();

    expect(
      await prisma.processingRun.findUniqueOrThrow({ where: { id: run.id } }),
    ).toMatchObject({ status: "SUCCEEDED" });
    expect(
      await prisma.knowledgeProposal.count({
        where: { processingRunId: run.id },
      }),
    ).toBe(0);

    const audit = await prisma.auditRecord.findFirstOrThrow({
      where: {
        action: PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
        resourceId: run.id,
      },
    });
    expect(audit.metadata).toMatchObject({ proposalCount: 0 });
  });

  it("fails without persisting proposals for invalid or provider errors", async () => {
    const first = await createPendingRun();
    engine.error = new InvalidProcessingResultError("bad schema");
    await executor.processBatch();
    expect(
      await prisma.processingRun.findUniqueOrThrow({
        where: { id: first.run.id },
      }),
    ).toMatchObject({
      status: "FAILED",
      errorCode: "INVALID_PROCESSING_RESULT",
    });
    expect(await prisma.knowledgeProposal.count()).toBe(0);

    await resetDatabase(prisma);
    const second = await createPendingRun();
    engine.error = new ProcessingEngineMappedError(
      GEMINI_PROVIDER_ERROR,
      "provider boom",
    );
    await executor.processBatch();
    expect(
      await prisma.processingRun.findUniqueOrThrow({
        where: { id: second.run.id },
      }),
    ).toMatchObject({
      status: "FAILED",
      errorCode: "GEMINI_PROVIDER_ERROR",
    });
    expect(await prisma.knowledgeProposal.count()).toBe(0);
  });

  it("rolls back proposals when success audit fails", async () => {
    const { run } = await createPendingRun();
    const auditSpy = jest
      .spyOn(auditWriter, "write")
      .mockRejectedValueOnce(new Error("Forced audit failure"));

    await expect(executor.processBatch()).rejects.toThrow(/Forced audit failure/);
    auditSpy.mockRestore();

    expect(
      await prisma.processingRun.findUniqueOrThrow({ where: { id: run.id } }),
    ).toMatchObject({ status: "RUNNING" });
    expect(await prisma.knowledgeProposal.count()).toBe(0);
  });

  it("rolls back SUCCEEDED when proposal insert fails", async () => {
    const { run } = await createPendingRun();
    const originalTransaction = prisma.$transaction.bind(prisma);
    const transactionSpy = jest
      .spyOn(prisma, "$transaction")
      .mockImplementation(((
        input: Parameters<PrismaService["$transaction"]>[0],
        options?: Parameters<PrismaService["$transaction"]>[1],
      ) => {
        if (typeof input === "function") {
          return originalTransaction(async (tx) => {
            Object.defineProperty(tx.knowledgeProposal, "createMany", {
              configurable: true,
              value: async () => {
                throw new Error("Forced proposal insert failure");
              },
            });
            return input(tx);
          }, options);
        }
        return originalTransaction(input as never, options);
      }) as typeof prisma.$transaction);

    await expect(executor.processBatch()).rejects.toThrow(
      /Forced proposal insert failure/,
    );
    transactionSpy.mockRestore();

    expect(
      await prisma.processingRun.findUniqueOrThrow({ where: { id: run.id } }),
    ).toMatchObject({ status: "RUNNING" });
    expect(await prisma.knowledgeProposal.count()).toBe(0);
    expect(
      await prisma.auditRecord.count({
        where: {
          action: PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
          resourceId: run.id,
        },
      }),
    ).toBe(0);
  });

  it("persists no proposals when ownership is lost", async () => {
    const { run, organizationId, sourceId } = await createPendingRun();
    const [claimed] = await repository.claimBatch({
      batchSize: 5,
      leaseDurationMs: executorConfig.leaseDurationMs,
      workerId: "old-worker",
    });

    await prisma.processingRun.update({
      where: { id: run.id },
      data: { leaseExpiresAt: new Date(Date.now() - 1_000) },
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
      result: engine.result,
    });

    expect(finalized).toBe(false);
    expect(await prisma.knowledgeProposal.count()).toBe(0);
    expect(
      await prisma.processingRun.findUniqueOrThrow({ where: { id: run.id } }),
    ).toMatchObject({
      status: "RUNNING",
      executionToken: reclaimed?.executionToken,
    });
  });

  it("does not allow two physical executions to persist two proposal sets", async () => {
    const { run } = await createPendingRun();
    await executor.processBatch();
    expect(
      await prisma.knowledgeProposal.count({
        where: { processingRunId: run.id },
      }),
    ).toBe(3);

    await executor.processBatch();
    expect(
      await prisma.knowledgeProposal.count({
        where: { processingRunId: run.id },
      }),
    ).toBe(3);
    expect(engine.calls).toBe(1);
  });

  it("keeps the executor disabled by default", () => {
    expect(executor.isPolling).toBe(false);
  });
});
