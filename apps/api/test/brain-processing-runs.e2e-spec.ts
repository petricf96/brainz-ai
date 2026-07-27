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

describe("Brain Processing Runs API (e2e)", () => {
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
    name = "Processing Org",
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
    content = "Source evidence content.",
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
    return response.body as { id: string };
  }

  async function processPending() {
    await outboxProcessor.processBatch();
    await executor.processBatch();
  }

  function listBrainRuns(
    brainId: string,
    actorAccessToken: string,
    query: Record<string, string | number | undefined> = {},
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/processing-runs`)
      .set(bearer(actorAccessToken))
      .query(query);
  }

  function getBrainRun(
    brainId: string,
    processingRunId: string,
    actorAccessToken: string,
  ) {
    return request(app.getHttpServer())
      .get(`/api/brains/${brainId}/processing-runs/${processingRunId}`)
      .set(bearer(actorAccessToken));
  }

  it("allows OWNER/ADMIN/EDITOR/VIEWER and denies unauthorized actors", async () => {
    const owner = await createUser("brain-runs-owner@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);
    await submitSource(brainId, owner.accessToken);
    await processPending();

    const admin = await createUser("brain-runs-admin@example.com");
    const editor = await createUser("brain-runs-editor@example.com");
    const viewer = await createUser("brain-runs-viewer@example.com");
    const orgMember = await createUser("brain-runs-member@example.com");
    const stranger = await createUser("brain-runs-stranger@example.com");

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

    for (const token of [
      owner.accessToken,
      admin.accessToken,
      editor.accessToken,
      viewer.accessToken,
    ]) {
      await listBrainRuns(brainId, token).expect(200);
    }

    await listBrainRuns(brainId, orgMember.accessToken).expect(403);
    await listBrainRuns(brainId, stranger.accessToken).expect(403);
  });

  it("returns 404 for inaccessible Brain", async () => {
    const owner = await createUser("brain-runs-missing@example.com");
    const stranger = await createUser("brain-runs-stranger-missing@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken);

    await listBrainRuns(brainId, stranger.accessToken).expect(403);

    const missingBrainId = "00000000-0000-4000-8000-000000000099";
    await listBrainRuns(missingBrainId, owner.accessToken).expect(404);
  });

  it("scopes runs to the requested Brain without cross-Brain leakage", async () => {
    const owner = await createUser("brain-runs-scope@example.com");
    const { brainId: brainA } = await createOrgWithBrain(owner.accessToken, "Org A");
    const { brainId: brainB } = await createOrgWithBrain(owner.accessToken, "Org B");

    const sourceA = await submitSource(brainA, owner.accessToken, "Brain A evidence", "A");
    await processPending();

    const sourceB = await submitSource(brainB, owner.accessToken, "Brain B evidence", "B");
    await processPending();

    const runsA = await listBrainRuns(brainA, owner.accessToken).expect(200);
    expect(runsA.body.items.length).toBeGreaterThanOrEqual(1);
    expect(
      runsA.body.items.every(
        (item: { brainId: string; source: { id: string } }) =>
          item.brainId === brainA && item.source.id === sourceA.id,
      ),
    ).toBe(true);

    const runsB = await listBrainRuns(brainB, owner.accessToken).expect(200);
    expect(
      runsB.body.items.every(
        (item: { brainId: string; source: { id: string } }) =>
          item.brainId === brainB && item.source.id === sourceB.id,
      ),
    ).toBe(true);
    expect(runsB.body.items.map((item: { id: string }) => item.id)).not.toEqual(
      runsA.body.items.map((item: { id: string }) => item.id),
    );
  });

  it("filters by status, trigger, sourceId and provider", async () => {
    const owner = await createUser("brain-runs-filters@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);

    const sourceOne = await submitSource(brainId, owner.accessToken, "One", "Source One");
    await processPending();

    const sourceTwo = await submitSource(brainId, owner.accessToken, "Two", "Source Two");
    await outboxProcessor.processBatch();
    engine.error = new Error("forced failure");
    await executor.processBatch();
    engine.error = null;

    const failedRun = await prisma.processingRun.findFirstOrThrow({
      where: { sourceId: sourceTwo.id },
    });
    await prisma.processingRun.create({
      data: {
        sourceId: sourceTwo.id,
        brainId,
        status: "PENDING",
        trigger: "MANUAL_RETRY",
        attemptNumber: 2,
        provider: "gemini",
        model: "retry-model",
      },
    });

    const byStatus = await listBrainRuns(brainId, owner.accessToken, {
      status: "FAILED",
    }).expect(200);
    expect(byStatus.body.items).toHaveLength(1);
    expect(byStatus.body.items[0].id).toBe(failedRun.id);

    const byTrigger = await listBrainRuns(brainId, owner.accessToken, {
      trigger: "MANUAL_RETRY",
    }).expect(200);
    expect(byTrigger.body.items.every((item: { trigger: string }) => item.trigger === "MANUAL_RETRY")).toBe(true);

    const bySource = await listBrainRuns(brainId, owner.accessToken, {
      sourceId: sourceOne.id,
    }).expect(200);
    expect(bySource.body.items.every((item: { source: { id: string } }) => item.source.id === sourceOne.id)).toBe(true);

    const byProvider = await listBrainRuns(brainId, owner.accessToken, {
      provider: "gemini",
    }).expect(200);
    expect(byProvider.body.items.length).toBeGreaterThanOrEqual(1);
    expect(byProvider.body.items.every((item: { provider: string | null }) => item.provider === "gemini")).toBe(true);

    void organizationId;
  });

  it("paginates with stable cursor ordering and repeated-cursor guard", async () => {
    const owner = await createUser("brain-runs-page@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken);
    await processPending();

    const sharedCreatedAt = new Date("2026-04-01T00:00:00.000Z");
    const ids = [
      "cccccccc-cccc-4ccc-8ccc-cccccccccc01",
      "cccccccc-cccc-4ccc-8ccc-cccccccccc02",
      "cccccccc-cccc-4ccc-8ccc-cccccccccc03",
    ];
    await prisma.processingRun.createMany({
      data: ids.map((id, index) => ({
        id,
        sourceId: source.id,
        brainId,
        status: "SUCCEEDED",
        trigger: "MANUAL_RETRY",
        attemptNumber: index + 2,
        provider: "gemini",
        model: "model",
        completedAt: new Date(),
        createdAt: sharedCreatedAt,
      })),
    });

    const pageOne = await listBrainRuns(brainId, owner.accessToken, { limit: 2 }).expect(200);
    expect(pageOne.body.items).toHaveLength(2);
    expect(pageOne.body.nextCursor).toBeTruthy();

    const pageTwo = await listBrainRuns(brainId, owner.accessToken, {
      limit: 2,
      cursor: pageOne.body.nextCursor,
    }).expect(200);
    expect(pageTwo.body.items.length).toBeGreaterThanOrEqual(1);
    expect(pageTwo.body.items[0].id).not.toBe(pageOne.body.items[0].id);

    const idsSeen = new Set([
      ...pageOne.body.items.map((item: { id: string }) => item.id),
      ...pageTwo.body.items.map((item: { id: string }) => item.id),
    ]);
    expect(idsSeen.size).toBe(pageOne.body.items.length + pageTwo.body.items.length);

    const stableCursor = encodeCreatedAtIdCursor({
      createdAt: sharedCreatedAt.toISOString(),
      id: ids[2]!,
    });
    const tiedPage = await listBrainRuns(brainId, owner.accessToken, {
      cursor: stableCursor,
      limit: 10,
    }).expect(200);
    expect(
      tiedPage.body.items.every(
        (item: { createdAt: string; id: string }) =>
          item.createdAt < sharedCreatedAt.toISOString() ||
          (item.createdAt === sharedCreatedAt.toISOString() && item.id < ids[2]!),
      ),
    ).toBe(true);
  });

  it("returns empty result when no runs exist", async () => {
    const owner = await createUser("brain-runs-empty@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken);

    const response = await listBrainRuns(brainId, owner.accessToken).expect(200);
    expect(response.body).toEqual({ items: [], nextCursor: null });
  });

  it("includes archived Source runs and excludes unsafe fields", async () => {
    const owner = await createUser("brain-runs-archived@example.com");
    const { organizationId, brainId } = await createOrgWithBrain(owner.accessToken);
    const source = await submitSource(brainId, owner.accessToken, "Archived source", "Archived");
    await processPending();

    await prisma.source.update({
      where: { id: source.id },
      data: { status: "ARCHIVED" },
    });

    await prisma.processingRun.updateMany({
      where: { sourceId: source.id },
      data: {
        errorCode: "SOURCE_NOT_ACTIVE",
        errorMessage: "hidden internal message",
        lockedAt: new Date(),
        lockedBy: "worker",
        leaseExpiresAt: new Date(),
        executionToken: "00000000-0000-4000-8000-000000000444",
      },
    });

    const response = await listBrainRuns(brainId, owner.accessToken).expect(200);
    expect(response.body.items.length).toBeGreaterThanOrEqual(1);
    expect(response.body.items[0]).toMatchObject({
      source: {
        id: source.id,
        title: "Archived",
      },
      error: { code: "SOURCE_NOT_ACTIVE" },
    });

    const serialized = JSON.stringify(response.body);
    expect(serialized).not.toContain("hidden internal message");
    expect(serialized).not.toContain("executionToken");
    expect(serialized).not.toContain("lockedBy");
    expect(serialized).not.toContain("leaseExpiresAt");

    void organizationId;
  });

  it("returns 409 for archived Brain", async () => {
    const owner = await createUser("brain-runs-archived-brain@example.com");
    const { brainId } = await createOrgWithBrain(owner.accessToken);
    await submitSource(brainId, owner.accessToken);
    await processPending();

    await prisma.brain.update({
      where: { id: brainId },
      data: { status: "ARCHIVED" },
    });

    await listBrainRuns(brainId, owner.accessToken).expect(409);
  });

  describe("GET /api/brains/:brainId/processing-runs/:processingRunId", () => {
    it("returns detail with source join, proposals and safe failure fields", async () => {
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
        "Evidence",
        "Pricing notes",
      );
      await processPending();

      const run = await prisma.processingRun.findFirstOrThrow({
        where: { sourceId: source.id },
      });

      await prisma.processingRun.update({
        where: { id: run.id },
        data: {
          errorCode: "PROCESSING_TIMEOUT",
          errorMessage: "hidden internal message",
          lockedAt: new Date(),
          lockedBy: "worker",
          leaseExpiresAt: new Date(),
          executionToken: "00000000-0000-4000-8000-000000000555",
        },
      });

      const proposal = await prisma.knowledgeProposal.findFirstOrThrow({
        where: { processingRunId: run.id },
      });

      const ownerDetail = await getBrainRun(brainId, run.id, owner.accessToken).expect(
        200,
      );
      const viewerDetail = await getBrainRun(brainId, run.id, viewer.accessToken).expect(
        200,
      );

      expect(ownerDetail.body).toMatchObject({
        id: run.id,
        brainId,
        status: "SUCCEEDED",
        source: {
          id: source.id,
          title: "Pricing notes",
          status: "ACTIVE",
        },
        error: { code: "PROCESSING_TIMEOUT" },
        proposalCount: 1,
        proposals: [
          {
            id: proposal.id,
            title: proposal.title,
            type: "FACT",
            status: "PENDING_REVIEW",
          },
        ],
        retryEligibility: {
          allowed: false,
          reason: expect.any(String),
        },
      });
      expect(viewerDetail.body.retryEligibility.allowed).toBe(false);
      expect(viewerDetail.body.retryEligibility.reason).toContain("Read-only");

      const serialized = JSON.stringify(ownerDetail.body);
      expect(serialized).not.toContain("hidden internal message");
      expect(serialized).not.toContain("executionToken");
      expect(serialized).not.toContain("lockedBy");
      expect(serialized).not.toContain("leaseExpiresAt");
    });

    it("denies cross-Brain access and unknown runs", async () => {
      const owner = await createUser("detail-scope@example.com");
      const { brainId: brainA } = await createOrgWithBrain(owner.accessToken, "A");
      const { brainId: brainB } = await createOrgWithBrain(owner.accessToken, "B");
      const source = await submitSource(brainA, owner.accessToken);
      await processPending();
      const run = await prisma.processingRun.findFirstOrThrow({
        where: { sourceId: source.id },
      });

      await getBrainRun(brainB, run.id, owner.accessToken).expect(404);
      await getBrainRun(
        brainA,
        "00000000-0000-4000-8000-000000000099",
        owner.accessToken,
      ).expect(404);
    });

    it("returns 403 without membership and 409 for archived Brain", async () => {
      const owner = await createUser("detail-auth@example.com");
      const stranger = await createUser("detail-stranger@example.com");
      const { brainId } = await createOrgWithBrain(owner.accessToken);
      const source = await submitSource(brainId, owner.accessToken);
      await processPending();
      const run = await prisma.processingRun.findFirstOrThrow({
        where: { sourceId: source.id },
      });

      await getBrainRun(brainId, run.id, stranger.accessToken).expect(403);

      await prisma.brain.update({
        where: { id: brainId },
        data: { status: "ARCHIVED" },
      });

      await getBrainRun(brainId, run.id, owner.accessToken).expect(409);
    });

    it("includes archived Source runs and retry eligibility for latest failed run", async () => {
      const owner = await createUser("detail-retry@example.com");
      const { brainId } = await createOrgWithBrain(owner.accessToken);
      const source = await submitSource(brainId, owner.accessToken, "Body", "Archived");
      await outboxProcessor.processBatch();
      engine.error = new Error("forced failure");
      await executor.processBatch();
      engine.error = null;

      const failedRun = await prisma.processingRun.findFirstOrThrow({
        where: { sourceId: source.id },
      });

      await prisma.source.update({
        where: { id: source.id },
        data: { status: "ARCHIVED" },
      });

      const detail = await getBrainRun(brainId, failedRun.id, owner.accessToken).expect(
        200,
      );

      expect(detail.body.source.status).toBe("ARCHIVED");
      expect(detail.body.status).toBe("FAILED");
      expect(detail.body.retryEligibility).toEqual({
        allowed: true,
        reason: null,
      });
    });
  });
});
