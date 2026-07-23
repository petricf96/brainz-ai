import { Injectable } from "@nestjs/common";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import { KnowledgeProposalNotFoundError } from "../../../knowledge.errors";
import { mapKnowledgeProposalConfidence } from "../knowledge-proposal.mapper";
import type { GetKnowledgeProposalInput } from "./get-knowledge-proposal.input";
import type { GetKnowledgeProposalResult } from "./get-knowledge-proposal.result";

@Injectable()
export class GetKnowledgeProposalUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(
    input: GetKnowledgeProposalInput,
  ): Promise<GetKnowledgeProposalResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const proposal = await this.prisma.knowledgeProposal.findFirst({
      where: {
        id: input.proposalId,
        brainId: input.brainId,
      },
      select: {
        id: true,
        organizationId: true,
        brainId: true,
        type: true,
        status: true,
        title: true,
        content: true,
        confidence: true,
        reviewedById: true,
        reviewedAt: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        source: {
          select: {
            id: true,
            type: true,
            title: true,
            createdAt: true,
          },
        },
        processingRun: {
          select: {
            id: true,
            attemptNumber: true,
            trigger: true,
            provider: true,
            model: true,
            createdAt: true,
            completedAt: true,
          },
        },
      },
    });

    if (!proposal) {
      throw new KnowledgeProposalNotFoundError();
    }

    return {
      id: proposal.id,
      organizationId: proposal.organizationId,
      brainId: proposal.brainId,
      type: proposal.type,
      status: proposal.status,
      title: proposal.title,
      content: proposal.content,
      confidence: mapKnowledgeProposalConfidence(proposal.confidence),
      source: {
        id: proposal.source.id,
        type: "PLAIN_TEXT",
        title: proposal.source.title,
        createdAt: proposal.source.createdAt.toISOString(),
      },
      processingRun: {
        id: proposal.processingRun.id,
        attemptNumber: proposal.processingRun.attemptNumber,
        trigger: proposal.processingRun.trigger,
        provider: proposal.processingRun.provider,
        model: proposal.processingRun.model,
        createdAt: proposal.processingRun.createdAt.toISOString(),
        completedAt: proposal.processingRun.completedAt?.toISOString() ?? null,
      },
      review: {
        reviewedById: proposal.reviewedById,
        reviewedAt: proposal.reviewedAt?.toISOString() ?? null,
        rejectionReason: proposal.rejectionReason,
      },
      createdAt: proposal.createdAt.toISOString(),
      updatedAt: proposal.updatedAt.toISOString(),
    };
  }
}
