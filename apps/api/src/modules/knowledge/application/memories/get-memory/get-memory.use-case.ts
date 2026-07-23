import { Injectable } from "@nestjs/common";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import { mapKnowledgeProposalConfidence } from "../../knowledge-proposals/knowledge-proposal.mapper";
import { MemoryNotFoundError } from "../../../knowledge.errors";
import type { GetMemoryInput } from "./get-memory.input";
import type { GetMemoryResult } from "./get-memory.result";

@Injectable()
export class GetMemoryUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(input: GetMemoryInput): Promise<GetMemoryResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const memory = await this.prisma.memory.findFirst({
      where: {
        id: input.memoryId,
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
        createdById: true,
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
        knowledgeProposal: {
          select: {
            id: true,
            type: true,
            title: true,
            confidence: true,
            reviewedById: true,
            reviewedAt: true,
          },
        },
      },
    });

    if (!memory) {
      throw new MemoryNotFoundError();
    }

    return {
      id: memory.id,
      organizationId: memory.organizationId,
      brainId: memory.brainId,
      type: memory.type,
      status: memory.status,
      title: memory.title,
      content: memory.content,
      source: {
        id: memory.source.id,
        type: "PLAIN_TEXT",
        title: memory.source.title,
        createdAt: memory.source.createdAt.toISOString(),
      },
      proposal: {
        id: memory.knowledgeProposal.id,
        type: memory.knowledgeProposal.type,
        title: memory.knowledgeProposal.title,
        confidence: mapKnowledgeProposalConfidence(
          memory.knowledgeProposal.confidence,
        ),
        reviewedById: memory.knowledgeProposal.reviewedById,
        reviewedAt: memory.knowledgeProposal.reviewedAt?.toISOString() ?? null,
      },
      createdById: memory.createdById,
      createdAt: memory.createdAt.toISOString(),
      updatedAt: memory.updatedAt.toISOString(),
    };
  }
}
