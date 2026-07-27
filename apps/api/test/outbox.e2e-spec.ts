import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import { ConfigModule } from "@nestjs/config";
import { PrismaClient } from "@prisma/client";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import { DatabaseModule } from "../src/infrastructure/database/database.module";
import { OUTBOX_HANDLERS } from "../src/infrastructure/outbox/application/outbox-handlers.token";
import { OutboxHandlerRegistry } from "../src/infrastructure/outbox/application/outbox-handler.registry";
import type { OutboxMessageHandler } from "../src/infrastructure/outbox/application/outbox-message-handler";
import type { OutboxMessageEnvelope } from "../src/infrastructure/outbox/application/outbox-message-envelope";
import { OutboxRepository } from "../src/infrastructure/outbox/persistence/outbox.repository";
import { OutboxWriter } from "../src/infrastructure/outbox/persistence/outbox.writer";
import {
  OUTBOX_CONFIG,
  type OutboxConfig,
} from "../src/infrastructure/outbox/processing/outbox.config";
import { OutboxProcessor } from "../src/infrastructure/outbox/processing/outbox.processor";
import { calculateOutboxRetryDelayMs } from "../src/infrastructure/outbox/processing/outbox.retry-policy";
import { resetDatabase } from "./test-utils";

class RecordingHandler implements OutboxMessageHandler {
  readonly eventName = "test.event";
  readonly handled: OutboxMessageEnvelope[] = [];
  failNext = false;

  async handle(message: OutboxMessageEnvelope): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("Simulated handler failure");
    }

    this.handled.push(message);
  }
}

class AlwaysFailingHandler implements OutboxMessageHandler {
  readonly eventName = "test.always_fail";

  async handle(): Promise<void> {
    throw new Error("Always fails");
  }
}

describe("Transactional Outbox (e2e)", () => {
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let writer: OutboxWriter;
  let repository: OutboxRepository;
  let processor: OutboxProcessor;
  let recordingHandler: RecordingHandler;

  const aggregateId = "11111111-1111-4111-8111-111111111111";

  const outboxConfig: OutboxConfig = {
    processorEnabled: false,
    pollIntervalMs: 1_000,
    batchSize: 20,
    maxAttempts: 3,
    lockTimeoutMs: 300_000,
  };

  beforeAll(async () => {
    recordingHandler = new RecordingHandler();
    const alwaysFailingHandler = new AlwaysFailingHandler();

    moduleFixture = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        DatabaseModule,
      ],
      providers: [
        {
          provide: OUTBOX_HANDLERS,
          useValue: [recordingHandler, alwaysFailingHandler],
        },
        {
          provide: OUTBOX_CONFIG,
          useValue: outboxConfig,
        },
        OutboxWriter,
        OutboxRepository,
        OutboxHandlerRegistry,
        OutboxProcessor,
      ],
    }).compile();

    await moduleFixture.init();

    prisma = moduleFixture.get(PrismaService);
    writer = moduleFixture.get(OutboxWriter);
    repository = moduleFixture.get(OutboxRepository);
    processor = moduleFixture.get(OutboxProcessor);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    recordingHandler.handled.length = 0;
    recordingHandler.failNext = false;
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await moduleFixture.close();
  });

  async function enqueueTestMessage(overrides?: {
    eventName?: string;
    availableAt?: Date;
  }) {
    return prisma.$transaction(async (tx) =>
      writer.enqueue(tx, {
        eventName: overrides?.eventName ?? "test.event",
        aggregateType: "TestAggregate",
        aggregateId,
        payload: { hello: "world", count: 1 },
        availableAt: overrides?.availableAt,
      }),
    );
  }

  it("enqueues a PENDING message", async () => {
    const result = await enqueueTestMessage();

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("PENDING");
    expect(message.attempts).toBe(0);
    expect(message.eventName).toBe("test.event");
  });

  it("stores payload as JSON", async () => {
    const result = await enqueueTestMessage();

    const rows = await prisma.$queryRaw<
      Array<{ payload_type: string; payload: unknown }>
    >`
      SELECT jsonb_typeof(payload) AS payload_type, payload
      FROM outbox_messages
      WHERE id = ${result.id}::uuid
    `;

    expect(rows[0]?.payload_type).toBe("object");
    expect(rows[0]?.payload).toEqual({ hello: "world", count: 1 });
  });

  it("claiming sets PROCESSING, increments attempts, and records lock metadata", async () => {
    const result = await enqueueTestMessage();

    const claimed = await repository.claimBatch({
      batchSize: 10,
      lockTimeoutMs: outboxConfig.lockTimeoutMs,
      workerId: "worker-a",
    });

    expect(claimed).toHaveLength(1);
    expect(claimed[0]?.id).toBe(result.id);
    expect(claimed[0]?.attempts).toBe(1);

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("PROCESSING");
    expect(message.attempts).toBe(1);
    expect(message.lockedBy).toBe("worker-a");
    expect(message.lockedAt).not.toBeNull();
  });

  it("prevents two claimers from claiming the same message concurrently", async () => {
    await enqueueTestMessage();

    const secondPrisma = new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.DATABASE_URL ??
            "postgresql://brainz:brainz@localhost:5432/brainz_test?schema=public",
        },
      },
    });
    await secondPrisma.$connect();

    const secondRepository = new OutboxRepository(
      secondPrisma as unknown as PrismaService,
    );

    try {
      const [first, second] = await Promise.all([
        repository.claimBatch({
          batchSize: 10,
          lockTimeoutMs: outboxConfig.lockTimeoutMs,
          workerId: "worker-1",
        }),
        secondRepository.claimBatch({
          batchSize: 10,
          lockTimeoutMs: outboxConfig.lockTimeoutMs,
          workerId: "worker-2",
        }),
      ]);

      const claimedIds = [...first, ...second].map((message) => message.id);
      expect(claimedIds).toHaveLength(1);
      expect(new Set(claimedIds).size).toBe(1);
    } finally {
      await secondPrisma.$disconnect();
    }
  });

  it("marks a message PROCESSED with processedAt on success", async () => {
    const result = await enqueueTestMessage();

    await processor.processBatch();

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("PROCESSED");
    expect(message.processedAt).not.toBeNull();
    expect(message.lockedAt).toBeNull();
    expect(message.lockedBy).toBeNull();
    expect(message.lastError).toBeNull();
    expect(recordingHandler.handled).toHaveLength(1);
  });

  it("schedules a retry with future availableAt on handler failure", async () => {
    const result = await enqueueTestMessage();
    recordingHandler.failNext = true;

    const before = Date.now();
    await processor.processBatch();
    const after = Date.now();

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("PENDING");
    expect(message.attempts).toBe(1);
    expect(message.lockedAt).toBeNull();
    expect(message.lockedBy).toBeNull();
    expect(message.lastError).toContain("Simulated handler failure");

    const expectedDelay = calculateOutboxRetryDelayMs(1);
    expect(message.availableAt.getTime()).toBeGreaterThanOrEqual(
      before + expectedDelay - 1_000,
    );
    expect(message.availableAt.getTime()).toBeLessThanOrEqual(
      after + expectedDelay + 1_000,
    );
  });

  it("moves a message to DEAD_LETTER after maximum attempts", async () => {
    const result = await enqueueTestMessage({
      eventName: "test.always_fail",
    });

    for (let attempt = 0; attempt < outboxConfig.maxAttempts; attempt += 1) {
      await prisma.outboxMessage.update({
        where: { id: result.id },
        data: { availableAt: new Date() },
      });
      await processor.processBatch();
    }

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("DEAD_LETTER");
    expect(message.attempts).toBe(outboxConfig.maxAttempts);
    expect(message.deadLetteredAt).not.toBeNull();
    expect(message.lockedAt).toBeNull();
  });

  it("reclaims a stale PROCESSING message", async () => {
    const result = await enqueueTestMessage();
    const staleLockedAt = new Date(Date.now() - outboxConfig.lockTimeoutMs - 1_000);

    await prisma.outboxMessage.update({
      where: { id: result.id },
      data: {
        status: "PROCESSING",
        lockedAt: staleLockedAt,
        lockedBy: "stale-worker",
        attempts: 1,
      },
    });

    const claimed = await repository.claimBatch({
      batchSize: 10,
      lockTimeoutMs: outboxConfig.lockTimeoutMs,
      workerId: "recovering-worker",
    });

    expect(claimed).toHaveLength(1);
    expect(claimed[0]?.id).toBe(result.id);
    expect(claimed[0]?.attempts).toBe(2);

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });
    expect(message.lockedBy).toBe("recovering-worker");
  });

  it("does not reclaim a non-stale PROCESSING message", async () => {
    const result = await enqueueTestMessage();

    await prisma.outboxMessage.update({
      where: { id: result.id },
      data: {
        status: "PROCESSING",
        lockedAt: new Date(),
        lockedBy: "active-worker",
        attempts: 1,
      },
    });

    const claimed = await repository.claimBatch({
      batchSize: 10,
      lockTimeoutMs: outboxConfig.lockTimeoutMs,
      workerId: "other-worker",
    });

    expect(claimed).toHaveLength(0);

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });
    expect(message.lockedBy).toBe("active-worker");
    expect(message.attempts).toBe(1);
  });

  it("treats an unknown event name as a processing failure", async () => {
    const result = await enqueueTestMessage({
      eventName: "test.unknown",
    });

    await processor.processBatch();

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("PENDING");
    expect(message.attempts).toBe(1);
    expect(message.lastError).toContain("No outbox handler registered");
  });

  it("rejects duplicate handler names during registry initialization", async () => {
    const duplicateA: OutboxMessageHandler = {
      eventName: "duplicate.event",
      handle: async () => undefined,
    };
    const duplicateB: OutboxMessageHandler = {
      eventName: "duplicate.event",
      handle: async () => undefined,
    };

    const duplicateModule = await Test.createTestingModule({
      providers: [
        {
          provide: OUTBOX_HANDLERS,
          useValue: [duplicateA, duplicateB],
        },
        OutboxHandlerRegistry,
      ],
    }).compile();

    await expect(duplicateModule.init()).rejects.toThrow(
      /Duplicate outbox handler registration/,
    );
  });

  it("does not start a background interval when the processor is disabled", () => {
    expect(processor.isPolling).toBe(false);
  });

  it("prevents a stale worker from overwriting PROCESSED after another worker succeeds", async () => {
    const result = await enqueueTestMessage();

    const [workerAClaim] = await repository.claimBatch({
      batchSize: 10,
      lockTimeoutMs: outboxConfig.lockTimeoutMs,
      workerId: "worker-a",
    });

    expect(workerAClaim?.id).toBe(result.id);

    const staleLockedAt = new Date(
      Date.now() - outboxConfig.lockTimeoutMs - 1_000,
    );
    await prisma.outboxMessage.update({
      where: { id: result.id },
      data: {
        lockedAt: staleLockedAt,
        lockedBy: "worker-a",
      },
    });

    const [workerBClaim] = await repository.claimBatch({
      batchSize: 10,
      lockTimeoutMs: outboxConfig.lockTimeoutMs,
      workerId: "worker-b",
    });

    expect(workerBClaim?.id).toBe(result.id);

    await recordingHandler.handle(workerBClaim!);

    const workerBProcessed = await repository.markProcessed({
      messageId: result.id,
      workerId: "worker-b",
    });
    expect(workerBProcessed).toBe(true);

    const workerAFailed = await repository.markFailed({
      messageId: result.id,
      workerId: "worker-a",
      attempts: workerAClaim!.attempts,
      maxAttempts: outboxConfig.maxAttempts,
      lastError: "stale worker failure",
      availableAt: new Date(),
    });
    expect(workerAFailed).toBeNull();

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("PROCESSED");
    expect(message.processedAt).not.toBeNull();
    expect(message.lockedBy).toBeNull();
    expect(recordingHandler.handled).toHaveLength(1);
  });

  it("prevents a stale worker from overwriting after another worker marks failed", async () => {
    const result = await enqueueTestMessage();

    const [workerAClaim] = await repository.claimBatch({
      batchSize: 10,
      lockTimeoutMs: outboxConfig.lockTimeoutMs,
      workerId: "worker-a",
    });

    const staleLockedAt = new Date(
      Date.now() - outboxConfig.lockTimeoutMs - 1_000,
    );
    await prisma.outboxMessage.update({
      where: { id: result.id },
      data: {
        lockedAt: staleLockedAt,
        lockedBy: "worker-a",
      },
    });

    const [workerBClaim] = await repository.claimBatch({
      batchSize: 10,
      lockTimeoutMs: outboxConfig.lockTimeoutMs,
      workerId: "worker-b",
    });

    const workerBFailed = await repository.markFailed({
      messageId: result.id,
      workerId: "worker-b",
      attempts: workerBClaim!.attempts,
      maxAttempts: outboxConfig.maxAttempts,
      lastError: "worker b failure",
      availableAt: new Date(Date.now() + 60_000),
    });
    expect(workerBFailed).toBe("PENDING");

    const workerAProcessed = await repository.markProcessed({
      messageId: result.id,
      workerId: "worker-a",
    });
    expect(workerAProcessed).toBe(false);

    const message = await prisma.outboxMessage.findUniqueOrThrow({
      where: { id: result.id },
    });

    expect(message.status).toBe("PENDING");
    expect(message.lastError).toBe("worker b failure");
    expect(message.lockedBy).toBeNull();
  });
});
