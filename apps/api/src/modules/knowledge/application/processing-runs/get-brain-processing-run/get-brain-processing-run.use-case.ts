import { Injectable } from "@nestjs/common";
import { BrainAccessDeniedError } from "../../../../brain-management/application/access/brain-access.errors";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import { ProcessingRunNotFoundError } from "../processing-retry.errors";
import { computeProcessingRunRetryEligibility } from "../compute-processing-run-retry-eligibility";
import { mapBrainProcessingRunDetail } from "../../sources/source-query.mapper";
import type { GetBrainProcessingRunInput } from "./get-brain-processing-run.input";
import type { GetBrainProcessingRunResult } from "./get-brain-processing-run.result";

@Injectable()
export class GetBrainProcessingRunUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(
    input: GetBrainProcessingRunInput,
  ): Promise<GetBrainProcessingRunResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const actorCanEdit = await this.actorCanEdit(input);

    const run = await this.prisma.processingRun.findFirst({
      where: {
        id: input.processingRunId,
        brainId: input.brainId,
      },
      select: {
        id: true,
        brainId: true,
        sourceId: true,
        status: true,
        trigger: true,
        attemptNumber: true,
        provider: true,
        model: true,
        errorCode: true,
        createdAt: true,
        startedAt: true,
        completedAt: true,
        failedAt: true,
        cancelledAt: true,
        source: {
          select: {
            id: true,
            title: true,
            status: true,
          },
        },
        knowledgeProposals: {
          select: {
            id: true,
            title: true,
            type: true,
            status: true,
            createdAt: true,
          },
          orderBy: [{ ordinal: "asc" }, { id: "asc" }],
        },
      },
    });

    if (!run) {
      throw new ProcessingRunNotFoundError();
    }

    const [latestRun, activeRunCount] = await Promise.all([
      this.prisma.processingRun.findFirst({
        where: { sourceId: run.sourceId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      }),
      this.prisma.processingRun.count({
        where: {
          sourceId: run.sourceId,
          status: { in: ["PENDING", "RUNNING"] },
        },
      }),
    ]);

    const retryEligibility = computeProcessingRunRetryEligibility({
      actorCanEdit,
      runId: run.id,
      runStatus: run.status,
      latestRunId: latestRun?.id ?? null,
      activeRunCount,
    });

    return mapBrainProcessingRunDetail({
      ...run,
      retryEligibility,
    });
  }

  private async actorCanEdit(input: GetBrainProcessingRunInput): Promise<boolean> {
    try {
      await this.brainAccessPolicy.requireEditorAccess({
        brainId: input.brainId,
        actorUserId: input.actorUserId,
      });
      return true;
    } catch (error) {
      if (error instanceof BrainAccessDeniedError) {
        return false;
      }
      throw error;
    }
  }
}
