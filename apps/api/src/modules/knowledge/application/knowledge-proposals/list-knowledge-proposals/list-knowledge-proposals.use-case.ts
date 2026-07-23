import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import {
  decodeKnowledgeProposalCursor,
  encodeKnowledgeProposalCursor,
} from "../knowledge-proposal-cursor";
import {
  buildKnowledgeProposalContentPreview,
  mapKnowledgeProposalConfidence,
} from "../knowledge-proposal.mapper";
import type { ListKnowledgeProposalsInput } from "./list-knowledge-proposals.input";
import type { ListKnowledgeProposalsResult } from "./list-knowledge-proposals.result";

const DEFAULT_LIMIT = 20;
const DEFAULT_STATUS = "PENDING_REVIEW" as const;

@Injectable()
export class ListKnowledgeProposalsUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(
    input: ListKnowledgeProposalsInput,
  ): Promise<ListKnowledgeProposalsResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const limit = input.limit ?? DEFAULT_LIMIT;
    const status = input.status ?? DEFAULT_STATUS;
    const cursor = input.cursor
      ? decodeKnowledgeProposalCursor(input.cursor)
      : null;

    const where: Prisma.KnowledgeProposalWhereInput = {
      brainId: input.brainId,
      status,
      ...(input.type ? { type: input.type } : {}),
      ...(input.sourceId ? { sourceId: input.sourceId } : {}),
      ...(input.processingRunId
        ? { processingRunId: input.processingRunId }
        : {}),
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              {
                AND: [
                  { createdAt: cursor.createdAt },
                  { id: { lt: cursor.id } },
                ],
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.knowledgeProposal.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        type: true,
        status: true,
        title: true,
        content: true,
        confidence: true,
        createdAt: true,
        reviewedAt: true,
        source: {
          select: {
            id: true,
            type: true,
            title: true,
          },
        },
        processingRun: {
          select: {
            id: true,
            attemptNumber: true,
            provider: true,
            model: true,
          },
        },
      },
    });

    const hasNextPage = rows.length > limit;
    const pageRows = hasNextPage ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map((row) => ({
        id: row.id,
        type: row.type,
        status: row.status,
        title: row.title,
        contentPreview: buildKnowledgeProposalContentPreview(row.content),
        confidence: mapKnowledgeProposalConfidence(row.confidence),
        source: {
          id: row.source.id,
          type: "PLAIN_TEXT",
          title: row.source.title,
        },
        processingRun: {
          id: row.processingRun.id,
          attemptNumber: row.processingRun.attemptNumber,
          provider: row.processingRun.provider,
          model: row.processingRun.model,
        },
        createdAt: row.createdAt.toISOString(),
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
      })),
      nextCursor:
        hasNextPage && lastRow
          ? encodeKnowledgeProposalCursor({
              createdAt: lastRow.createdAt.toISOString(),
              id: lastRow.id,
            })
          : null,
    };
  }
}
