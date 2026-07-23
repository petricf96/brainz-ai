import { Injectable } from "@nestjs/common";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import { SourceNotFoundError } from "../../../knowledge.errors";
import { mapProcessingRunSummary } from "../source-query.mapper";
import type { GetSourceInput } from "./get-source.input";
import type { GetSourceResult } from "./get-source.result";

@Injectable()
export class GetSourceUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(input: GetSourceInput): Promise<GetSourceResult> {
    const access = await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const source = await this.prisma.source.findFirst({
      where: {
        id: input.sourceId,
        brainId: input.brainId,
      },
      select: {
        id: true,
        brainId: true,
        type: true,
        status: true,
        title: true,
        content: true,
        submittedById: true,
        createdAt: true,
      },
    });

    if (!source) {
      throw new SourceNotFoundError();
    }

    const [latestRun, totalRuns, proposalGroups] = await Promise.all([
      this.prisma.processingRun.findFirst({
        where: { sourceId: source.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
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
        },
      }),
      this.prisma.processingRun.count({
        where: { sourceId: source.id },
      }),
      this.prisma.knowledgeProposal.groupBy({
        by: ["status"],
        where: { sourceId: source.id },
        _count: { _all: true },
      }),
    ]);

    let pendingProposalCount = 0;
    let approvedProposalCount = 0;
    let rejectedProposalCount = 0;

    for (const group of proposalGroups) {
      if (group.status === "PENDING_REVIEW") {
        pendingProposalCount = group._count._all;
      } else if (group.status === "APPROVED") {
        approvedProposalCount = group._count._all;
      } else if (group.status === "REJECTED") {
        rejectedProposalCount = group._count._all;
      }
    }

    const proposalCount =
      pendingProposalCount + approvedProposalCount + rejectedProposalCount;

    return {
      id: source.id,
      organizationId: access.organizationId,
      brainId: source.brainId,
      type: source.type,
      status: source.status,
      title: source.title,
      content: source.content,
      submittedById: source.submittedById,
      createdAt: source.createdAt.toISOString(),
      processing: {
        latestRun: latestRun ? mapProcessingRunSummary(latestRun) : null,
        totalRuns,
        proposalCount,
        pendingProposalCount,
        approvedProposalCount,
        rejectedProposalCount,
      },
    };
  }
}
