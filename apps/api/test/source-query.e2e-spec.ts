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
import { encodeCreatedAtIdCursor } from "../src/modules/knowledge/application/shared/created-at-id-cursor";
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
        title: "Fact",
        content: "A fact from processing.",
        confidence: 0.9,
      },
    ],
  };

  error: Error | null = null;

  async process(): Promise<ProcessSourceResult> {
    if (this.error) {
      throw this.error;
    }
    return this.result;
  }
}

describe("Source and Processing Read API (e2e)", () => {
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
    engine.error = null;
    engine.result = {
      provider: "gemini",
      model: "gemini-3-flash-preview",
      proposals: [
        {
          type: "FACT",
          title: "Fact",
          content: "A fact from processing.",
          confidence: 0.9,
        },
      ],
    };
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
    name = "Source Org",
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

  async function submitSource(
    brainId: string,
    actorAccessToken: string,
    content = "Original source evidence content.",
    title: string | null = "Source title",
  ) {
    const response = await request(app.getHttpServer())
      .post(`/api/brains/${brainId}/sources`)
      .set(bearer(actorAccessToken))
      .send({
        ...(title === null ? {} : { title }),
        content,
      })
      .expect(201);
    return response.body as { id: string; content: string };
  }

  async function processPending() {
    await outboxProcessor.processBatch();
    await executor.processBatch();
  }

  function list(
    brainId: string,
    actorAccessToken: string,
    query: Record<string, string | number | undefined> = {},
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources`)
      .set(bearer(actorAccessToken))
      .query(query);
  }

  function detail(brainId: string, sourceId: string, actorAccessToken: string) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources/${sourceId}`)
      .set(bearer(actorAccessToken));
  }

  function history(
    brainId: string,
    sourceId: string,
    actorAccessToken: string,
    query: Record<string, string | number | undefined> = {},
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources/${sourceId}/processing-runs`)
      .set(bearer(actorAccessToken))
      .query(query);
  }

  it("allows OWNER/ADMIN/EDITOR/VIEWER and denies unauthorized actors", async () => {
    const owner = await createUser("owner@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);
    await submitSource(brainId, owner.accessToken);
    await processPending();

    const admin = await createUser("admin@example.com");
    const editor = await createUser("editor@example.com");
    const viewer = await createUser("viewer@example.com");
    const orgMember = await createUser("member@example.com");
    const stranger = await createUser("stranger@example.com");

    await prisma.organizationMembership.createMany({
      data: [
        { organizationId, userId: admin.id, role: "ADMIN" },
        { organizationId, userId: editor.id, role: "EDITOR" },
        { organizationId, userId: viewer.id, role: "VIEWER" },
        { organizationId, userId: orgMember.id, role: "VIEWER" },
      ],
    });
    await prisma.brainMembership.createMany({
      data: [
        { brainId, userId: admin.id, role: "ADMIN" },
        { brainId, userId: editor.id, role: "EDITOR" },
        { brainId, userId: viewer.id, role: "VIEWER" },
      ],
    });

    await list(brainId, owner.accessToken).expect(200);
    await list(brainId, admin.accessToken).expect(200);
    await list(brainId, editor.accessToken).expect(200);
    await list(brainId, viewer.accessToken).expect(200);
    await list(brainId, orgMember.accessToken).expect(403);
    await list(brainId, stranger.accessToken).expect(403);
  });

  it("rejects Source read endpoints without authentication", async () => {
    const owner = await createUser("no-auth-owner@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);
    await processPending();

    await request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources`)
      .expect(401);
    await request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources/${source.id}`)
      .expect(401);
    await request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources/${source.id}/processing-runs`)
      .expect(401);
  });

  it("rejects legacy actorUserId query parameter on Source read endpoints", async () => {
    const owner = await createUser("legacy-owner@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);
    await processPending();

    await request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources`)
      .set(bearer(owner.accessToken))
      .query({ actorUserId: owner.id })
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources/${source.id}`)
      .set(bearer(owner.accessToken))
      .query({ actorUserId: owner.id })
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources/${source.id}/processing-runs`)
      .set(bearer(owner.accessToken))
      .query({ actorUserId: owner.id })
      .expect(400);
  });

  it("returns 404/409 for missing and archived Brains and isolates cross-Brain Sources", async () => {
    const owner = await createUser("scope-owner@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken, "Scope A");
    const source = await submitSource(brainId, owner.accessToken);
    await processPending();

    const otherOwner = await createUser("scope-other@example.com");
    const other = await createOrgWithBrain(otherOwner.accessToken, "Scope B");
    const otherSource = await submitSource(other.brainId, otherOwner.accessToken);
    await processPending();

    await list("00000000-0000-4000-8000-000000000099", owner.accessToken).expect(404);

    const listed = await list(brainId, owner.accessToken).expect(200);
    expect(
      listed.body.items.every(
        (item: { id: string }) => item.id !== otherSource.id,
      ),
    ).toBe(true);

    await detail(brainId, otherSource.id, owner.accessToken).expect(404);
    await history(brainId, otherSource.id, owner.accessToken).expect(404);

    await prisma.brain.update({
      where: { id: brainId },
      data: { status: "ARCHIVED", archivedAt: new Date() },
    });
    await list(brainId, owner.accessToken).expect(409);
    await detail(brainId, source.id, owner.accessToken).expect(409);
  });

  it("lists ACTIVE Sources with filters, limits, cursors and safe previews", async () => {
    const owner = await createUser("list-owner@example.com");
    const otherSubmitter = await createUser("submitter@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);
    await prisma.organizationMembership.create({
      data: {
        organizationId,
        userId: otherSubmitter.id,
        role: "EDITOR",
      },
    });
    await prisma.brainMembership.create({
      data: { brainId, userId: otherSubmitter.id, role: "EDITOR" },
    });

    const longContent = `${"β".repeat(320)} trailing`;
    const first = await submitSource(brainId, owner.accessToken, longContent);
    const second = await submitSource(
      brainId,
      otherSubmitter.accessToken,
      "Short evidence",
    );
    await processPending();

    const defaultList = await list(brainId, owner.accessToken).expect(200);
    expect(defaultList.body.items).toHaveLength(2);
    expect(
      defaultList.body.items.every(
        (item: { status: string }) => item.status === "ACTIVE",
      ),
    ).toBe(true);
    expect(defaultList.body.items[0]).not.toHaveProperty("content");
    expect(JSON.stringify(defaultList.body)).not.toContain(longContent);
    const longItem = defaultList.body.items.find(
      (item: { id: string }) => item.id === first.id,
    );
    expect(Array.from(longItem.contentPreview.replace(/…$/u, "")).length).toBe(
      300,
    );
    expect(longItem.contentPreview.endsWith("…")).toBe(true);

    const byType = await list(brainId, owner.accessToken, { type: "PLAIN_TEXT" }).expect(
      200,
    );
    expect(byType.body.items).toHaveLength(2);

    const bySubmitter = await list(brainId, owner.accessToken, {
      submittedById: otherSubmitter.id,
    }).expect(200);
    expect(bySubmitter.body.items).toHaveLength(1);
    expect(bySubmitter.body.items[0].id).toBe(second.id);

    const combined = await list(brainId, owner.accessToken, {
      type: "PLAIN_TEXT",
      submittedById: owner.id,
    }).expect(200);
    expect(combined.body.items).toHaveLength(1);
    expect(combined.body.items[0].id).toBe(first.id);

    await list(brainId, owner.accessToken, { limit: 0 }).expect(400);
    await list(brainId, owner.accessToken, { limit: 101 }).expect(400);
    await list(brainId, owner.accessToken, { submittedById: "bad" }).expect(400);
    await list(brainId, owner.accessToken, { type: "PDF" }).expect(400);
    await list(brainId, owner.accessToken, { cursor: "%%%" }).expect(400);
    await list(brainId, owner.accessToken, { cursor: "v9.abc" }).expect(400);
  });

  it("paginates Sources including equal createdAt ties and applies default limit", async () => {
    const owner = await createUser("page-owner@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken);
    const fixed = new Date("2026-02-01T00:00:00.000Z");

    for (let index = 0; index < 3; index += 1) {
      await submitSource(brainId, owner.accessToken, `Evidence ${index}`, `Title ${index}`);
    }
    await prisma.source.updateMany({
      where: { brainId },
      data: { createdAt: fixed },
    });

    const ordered = await prisma.source.findMany({
      where: { brainId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const page1 = await list(brainId, owner.accessToken, { limit: 2 }).expect(200);
    expect(page1.body.items.map((item: { id: string }) => item.id)).toEqual([
      ordered[0]!.id,
      ordered[1]!.id,
    ]);
    expect(page1.body.nextCursor).toEqual(expect.any(String));

    const page2 = await list(brainId, owner.accessToken, {
      limit: 2,
      cursor: page1.body.nextCursor,
    }).expect(200);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.items[0].id).toBe(ordered[2]!.id);

    for (let index = 0; index < 22; index += 1) {
      await submitSource(brainId, owner.accessToken, `Bulk ${index}`, `Bulk ${index}`);
    }
    const defaultLimit = await list(brainId, owner.accessToken).expect(200);
    expect(defaultLimit.body.items).toHaveLength(20);
    expect(defaultLimit.body.nextCursor).toEqual(expect.any(String));
  });

  it("projects latest ProcessingRun and filters by processingStatus correctly", async () => {
    const owner = await createUser("proc-owner@example.com");
    const { brainId, organizationId } = await createOrgWithBrain(owner.accessToken);

    const succeeded = await submitSource(brainId, owner.accessToken, "Succeeded evidence");
    await processPending();

    const failed = await submitSource(brainId, owner.accessToken, "Failed evidence");
    await outboxProcessor.processBatch();
    engine.error = new Error("forced failure");
    await executor.processBatch();
    engine.error = null;

    const pending = await submitSource(brainId, owner.accessToken, "Pending evidence");
    await outboxProcessor.processBatch();

    const running = await submitSource(brainId, owner.accessToken, "Running evidence");
    await outboxProcessor.processBatch();
    await prisma.processingRun.updateMany({
      where: { sourceId: running.id },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        lockedAt: new Date(),
        lockedBy: "worker",
        leaseExpiresAt: new Date(Date.now() + 60_000),
        executionToken: "00000000-0000-4000-8000-000000000111",
      },
    });

    const cancelled = await submitSource(brainId, owner.accessToken, "Cancelled evidence");
    await outboxProcessor.processBatch();
    await prisma.processingRun.updateMany({
      where: { sourceId: cancelled.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
      },
    });

    const multi = await submitSource(brainId, owner.accessToken, "Multi-run evidence");
    await outboxProcessor.processBatch();
    const olderFailed = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: multi.id },
    });
    await prisma.processingRun.update({
      where: { id: olderFailed.id },
      data: {
        status: "FAILED",
        failedAt: new Date(),
        errorCode: "OLD_FAILURE",
        errorMessage: "old secret",
        createdAt: new Date("2025-01-01T00:00:00.000Z"),
      },
    });
    await prisma.processingRun.create({
      data: {
        sourceId: multi.id,
        brainId,
        status: "SUCCEEDED",
        trigger: "MANUAL_RETRY",
        attemptNumber: 2,
        provider: "gemini",
        model: "retry-model",
        completedAt: new Date(),
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
      },
    });
    await prisma.knowledgeProposal.create({
      data: {
        organizationId,
        brainId,
        sourceId: multi.id,
        processingRunId: (
          await prisma.processingRun.findFirstOrThrow({
            where: { sourceId: multi.id, attemptNumber: 2 },
          })
        ).id,
        ordinal: 0,
        type: "FACT",
        status: "PENDING_REVIEW",
        title: "From latest",
        content: "Latest run proposal",
      },
    });

    const notProcessed = await submitSource(
      brainId,
      owner.accessToken,
      "Not processed evidence",
    );

    const none = await list(brainId, owner.accessToken, {
      processingStatus: "NOT_PROCESSED",
    }).expect(200);
    expect(none.body.items.map((item: { id: string }) => item.id)).toEqual([
      notProcessed.id,
    ]);
    expect(none.body.items[0].processing).toMatchObject({
      latestRunId: null,
      status: null,
      proposalCount: 0,
    });

    for (const status of [
      "PENDING",
      "RUNNING",
      "SUCCEEDED",
      "FAILED",
      "CANCELLED",
    ] as const) {
      const response = await list(brainId, owner.accessToken, {
        processingStatus: status,
      }).expect(200);
      expect(
        response.body.items.every(
          (item: { processing: { status: string | null } }) =>
            item.processing.status === status,
        ),
      ).toBe(true);
    }

    const failedFilter = await list(brainId, owner.accessToken, {
      processingStatus: "FAILED",
    }).expect(200);
    expect(
      failedFilter.body.items.map((item: { id: string }) => item.id),
    ).toEqual([failed.id]);

    const succeededFilter = await list(brainId, owner.accessToken, {
      processingStatus: "SUCCEEDED",
    }).expect(200);
    const succeededIds = succeededFilter.body.items.map(
      (item: { id: string }) => item.id,
    );
    expect(succeededIds).toEqual(
      expect.arrayContaining([succeeded.id, multi.id]),
    );
    expect(succeededIds).not.toContain(failed.id);

    const multiItem = succeededFilter.body.items.find(
      (item: { id: string }) => item.id === multi.id,
    );
    expect(multiItem.processing.proposalCount).toBe(1);
    expect(multiItem.processing.attemptNumber).toBe(2);
    expect(multiItem.processing.trigger).toBe("MANUAL_RETRY");

    void pending;
    void running;
    void cancelled;
  });

  it("returns Source detail with content, aggregates and safe processing summary", async () => {
    const owner = await createUser("detail-owner@example.com");
    const viewer = await createUser("detail-viewer@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);
    await prisma.organizationMembership.create({
      data: { organizationId, userId: viewer.id, role: "VIEWER" },
    });
    await prisma.brainMembership.create({
      data: { brainId, userId: viewer.id, role: "VIEWER" },
    });

    const source = await submitSource(
      brainId,
      owner.accessToken,
      "Complete evidence body for detail.",
    );
    await processPending();

    const proposals = await prisma.knowledgeProposal.findMany({
      where: { sourceId: source.id },
    });
    await request(app.getHttpServer())
      .post(
        `/api/brains/${brainId}/knowledge-proposals/${proposals[0]!.id}/approve`,
      )
      .set(bearer(owner.accessToken))
      .send({
        expectedUpdatedAt: proposals[0]!.updatedAt.toISOString(),
      })
      .expect(200);

    const secondRun = await prisma.processingRun.create({
      data: {
        sourceId: source.id,
        brainId,
        status: "FAILED",
        trigger: "MANUAL_RETRY",
        attemptNumber: 2,
        errorCode: "GEMINI_PROVIDER_ERROR",
        errorMessage: "secret provider dump",
        failedAt: new Date(),
        lockedAt: new Date(),
        lockedBy: "worker",
        leaseExpiresAt: new Date(),
        executionToken: "00000000-0000-4000-8000-000000000222",
      },
    });
    await prisma.knowledgeProposal.create({
      data: {
        organizationId,
        brainId,
        sourceId: source.id,
        processingRunId: secondRun.id,
        ordinal: 0,
        type: "DECISION",
        status: "REJECTED",
        title: "Rejected",
        content: "Rejected content",
        rejectionReason: "nope",
        reviewedById: owner.id,
        reviewedAt: new Date(),
      },
    });
    await prisma.knowledgeProposal.create({
      data: {
        organizationId,
        brainId,
        sourceId: source.id,
        processingRunId: secondRun.id,
        ordinal: 1,
        type: "PROCEDURE",
        status: "PENDING_REVIEW",
        title: "Pending",
        content: "Pending content",
      },
    });

    const empty = await submitSource(brainId, owner.accessToken, "No runs yet");

    const ownerDetail = await detail(brainId, source.id, owner.accessToken).expect(200);
    const viewerDetail = await detail(brainId, source.id, viewer.accessToken).expect(
      200,
    );

    expect(ownerDetail.body.content).toBe("Complete evidence body for detail.");
    expect(viewerDetail.body.content).toBe(ownerDetail.body.content);
    expect(ownerDetail.body.processing.totalRuns).toBe(2);
    expect(ownerDetail.body.processing.latestRun).toMatchObject({
      id: secondRun.id,
      status: "FAILED",
      errorCode: "GEMINI_PROVIDER_ERROR",
    });
    expect(ownerDetail.body.processing).toMatchObject({
      proposalCount: 3,
      pendingProposalCount: 1,
      approvedProposalCount: 1,
      rejectedProposalCount: 1,
    });
    expect(
      ownerDetail.body.processing.pendingProposalCount +
        ownerDetail.body.processing.approvedProposalCount +
        ownerDetail.body.processing.rejectedProposalCount,
    ).toBe(ownerDetail.body.processing.proposalCount);

    const serialized = JSON.stringify(ownerDetail.body);
    expect(serialized).not.toContain("secret provider dump");
    expect(serialized).not.toContain("executionToken");
    expect(serialized).not.toContain("lockedBy");
    expect(serialized).not.toContain("leaseExpiresAt");

    const emptyDetail = await detail(brainId, empty.id, owner.accessToken).expect(200);
    expect(emptyDetail.body.processing.latestRun).toBeNull();
    expect(emptyDetail.body.processing.totalRuns).toBe(0);

    await request(app.getHttpServer())
      .get(`/api/brains/${brainId}/sources/not-a-uuid`)
      .set(bearer(owner.accessToken))
      .expect(400);
  });

  it("lists ProcessingRun history with filters, pagination and safe fields", async () => {
    const owner = await createUser("history-owner@example.com");
    const viewer = await createUser("history-viewer@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);
    await prisma.organizationMembership.create({
      data: { organizationId, userId: viewer.id, role: "VIEWER" },
    });
    await prisma.brainMembership.create({
      data: { brainId, userId: viewer.id, role: "VIEWER" },
    });

    const source = await submitSource(brainId, owner.accessToken);
    await processPending();
    const firstRun = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: source.id },
    });

    const sharedCreatedAt = new Date("2026-03-01T00:00:00.000Z");
    const ids = [
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    ];
    await prisma.processingRun.createMany({
      data: ids.map((id, index) => ({
        id,
        sourceId: source.id,
        brainId,
        status: index === 0 ? "FAILED" : "SUCCEEDED",
        trigger: index === 0 ? "MANUAL_RETRY" : "SOURCE_SUBMITTED",
        attemptNumber: index + 2,
        provider: "gemini",
        model: "model",
        errorCode: index === 0 ? "TIMEOUT" : null,
        errorMessage: index === 0 ? "hidden message" : null,
        lockedAt: new Date(),
        lockedBy: "worker",
        leaseExpiresAt: new Date(),
        executionToken: "00000000-0000-4000-8000-000000000333",
        createdAt: sharedCreatedAt,
        failedAt: index === 0 ? new Date() : null,
        completedAt: index === 0 ? null : new Date(),
      })),
    });
    await prisma.knowledgeProposal.create({
      data: {
        organizationId,
        brainId,
        sourceId: source.id,
        processingRunId: ids[0]!,
        ordinal: 0,
        type: "FACT",
        status: "PENDING_REVIEW",
        title: "Only on failed",
        content: "count me",
      },
    });

    await history(brainId, source.id, owner.accessToken).expect(200);
    await history(brainId, source.id, viewer.accessToken).expect(200);

    const all = await history(brainId, source.id, owner.accessToken, { limit: 10 }).expect(
      200,
    );
    expect(all.body.items.length).toBeGreaterThanOrEqual(4);

    const failedOnly = await history(brainId, source.id, owner.accessToken, {
      status: "FAILED",
    }).expect(200);
    expect(failedOnly.body.items).toHaveLength(1);
    expect(failedOnly.body.items[0]).toMatchObject({
      id: ids[0],
      error: { code: "TIMEOUT" },
      proposalCount: 1,
    });

    const triggerFilter = await history(brainId, source.id, owner.accessToken, {
      trigger: "MANUAL_RETRY",
    }).expect(200);
    expect(
      triggerFilter.body.items.every(
        (item: { trigger: string }) => item.trigger === "MANUAL_RETRY",
      ),
    ).toBe(true);

    const page1 = await history(brainId, source.id, owner.accessToken, {
      limit: 2,
    }).expect(200);
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    const page2 = await history(brainId, source.id, owner.accessToken, {
      limit: 2,
      cursor: page1.body.nextCursor,
    }).expect(200);
    const historyIds = [
      ...page1.body.items.map((item: { id: string }) => item.id),
      ...page2.body.items.map((item: { id: string }) => item.id),
    ];
    expect(new Set(historyIds).size).toBe(historyIds.length);

    const equalPage = await history(brainId, source.id, owner.accessToken, {
      limit: 2,
      cursor: encodeCreatedAtIdCursor({
        createdAt: sharedCreatedAt.toISOString(),
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
      }),
    }).expect(200);
    expect(equalPage.body.items[0].id).toBe(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    );

    const successItem = all.body.items.find(
      (item: { id: string }) => item.id === firstRun.id,
    );
    expect(successItem.error).toBeNull();

    const serialized = JSON.stringify(all.body);
    expect(serialized).not.toContain("hidden message");
    expect(serialized).not.toContain("lockedBy");
    expect(serialized).not.toContain("leaseExpiresAt");
    expect(serialized).not.toContain("executionToken");

    await history(brainId, "00000000-0000-4000-8000-000000000044", owner.accessToken).expect(
      404,
    );
    await history(brainId, source.id, owner.accessToken, { cursor: "bad" }).expect(400);
    await history(brainId, source.id, owner.accessToken, { status: "DONE" }).expect(400);
    await history(brainId, source.id, owner.accessToken, {
      trigger: "AUTO",
    }).expect(400);
  });

  it("does not write audits or mutate records on reads", async () => {
    const owner = await createUser("side-effect@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);
    await processPending();
    const run = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: source.id },
    });
    const auditsBefore = await prisma.auditRecord.count({
      where: { organizationId },
    });
    const sourceBefore = await prisma.source.findUniqueOrThrow({
      where: { id: source.id },
    });
    const runBefore = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });

    await list(brainId, owner.accessToken).expect(200);
    await detail(brainId, source.id, owner.accessToken).expect(200);
    await history(brainId, source.id, owner.accessToken).expect(200);

    const sourceAfter = await prisma.source.findUniqueOrThrow({
      where: { id: source.id },
    });
    const runAfter = await prisma.processingRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(sourceAfter.updatedAt.toISOString()).toBe(
      sourceBefore.updatedAt.toISOString(),
    );
    expect(runAfter.updatedAt.toISOString()).toBe(
      runBefore.updatedAt.toISOString(),
    );
    expect(
      await prisma.auditRecord.count({ where: { organizationId } }),
    ).toBe(auditsBefore);
  });
});
