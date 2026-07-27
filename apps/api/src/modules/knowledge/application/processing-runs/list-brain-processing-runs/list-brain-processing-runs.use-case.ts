import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import { InvalidProcessingRunCursorError } from "../../../knowledge.errors";
import {
  decodeCreatedAtIdCursor,
  encodeCreatedAtIdCursor,
} from "../../shared/created-at-id-cursor";
import { mapBrainProcessingRunSummary } from "../../sources/source-query.mapper";
import type { ListBrainProcessingRunsInput } from "./list-brain-processing-runs.input";
import type { ListBrainProcessingRunsResult } from "./list-brain-processing-runs.result";

const DEFAULT_LIMIT = 20;

@Injectable()
export class ListBrainProcessingRunsUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(
    input: ListBrainProcessingRunsInput,
  ): Promise<ListBrainProcessingRunsResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const limit = input.limit ?? DEFAULT_LIMIT;
    const cursor = input.cursor
      ? decodeCreatedAtIdCursor(
          input.cursor,
          (message) =>
            new InvalidProcessingRunCursorError(
              message ?? "Invalid processing run cursor",
            ),
        )
      : null;

    const where: Prisma.ProcessingRunWhereInput = {
      brainId: input.brainId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.trigger ? { trigger: input.trigger } : {}),
      ...(input.sourceId ? { sourceId: input.sourceId } : {}),
      ...(input.provider ? { provider: input.provider } : {}),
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

    const rows = await this.prisma.processingRun.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        brainId: true,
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
        source: {
          select: {
            id: true,
            title: true,
          },
        },
        _count: {
          select: {
            knowledgeProposals: true,
          },
        },
      },
    });

    const hasNextPage = rows.length > limit;
    const pageRows = hasNextPage ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapBrainProcessingRunSummary),
      nextCursor:
        hasNextPage && lastRow
          ? encodeCreatedAtIdCursor({
              createdAt: lastRow.createdAt.toISOString(),
              id: lastRow.id,
            })
          : null,
    };
  }
}
