import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import { buildContentPreview } from "../../shared/content-preview";
import { decodeMemoryCursor, encodeMemoryCursor } from "../memory-cursor";
import type { ListMemoriesInput } from "./list-memories.input";
import type { ListMemoriesResult } from "./list-memories.result";

const DEFAULT_LIMIT = 20;
const DEFAULT_STATUS = "ACTIVE" as const;

@Injectable()
export class ListMemoriesUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(input: ListMemoriesInput): Promise<ListMemoriesResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const limit = input.limit ?? DEFAULT_LIMIT;
    const status = input.status ?? DEFAULT_STATUS;
    const cursor = input.cursor ? decodeMemoryCursor(input.cursor) : null;

    const where: Prisma.MemoryWhereInput = {
      brainId: input.brainId,
      status,
      ...(input.type ? { type: input.type } : {}),
      ...(input.sourceId ? { sourceId: input.sourceId } : {}),
      ...(input.knowledgeProposalId
        ? { knowledgeProposalId: input.knowledgeProposalId }
        : {}),
      ...(input.createdById ? { createdById: input.createdById } : {}),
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

    const rows = await this.prisma.memory.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        type: true,
        status: true,
        title: true,
        content: true,
        sourceId: true,
        knowledgeProposalId: true,
        createdById: true,
        createdAt: true,
        updatedAt: true,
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
        contentPreview: buildContentPreview(row.content),
        provenance: {
          sourceId: row.sourceId,
          knowledgeProposalId: row.knowledgeProposalId,
          createdById: row.createdById,
        },
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      nextCursor:
        hasNextPage && lastRow
          ? encodeMemoryCursor({
              createdAt: lastRow.createdAt.toISOString(),
              id: lastRow.id,
            })
          : null,
    };
  }
}
