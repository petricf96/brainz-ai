import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import {
  InvalidProcessingRunCursorError,
  SourceNotFoundError,
} from "../../../knowledge.errors";
import {
  decodeCreatedAtIdCursor,
  encodeCreatedAtIdCursor,
} from "../../shared/created-at-id-cursor";
import { mapProcessingRunListItem } from "../source-query.mapper";
import type { ListSourceProcessingRunsInput } from "./list-source-processing-runs.input";
import type { ListSourceProcessingRunsResult } from "./list-source-processing-runs.result";

const DEFAULT_LIMIT = 20;

@Injectable()
export class ListSourceProcessingRunsUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
  ) {}

  async execute(
    input: ListSourceProcessingRunsInput,
  ): Promise<ListSourceProcessingRunsResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const source = await this.prisma.source.findFirst({
      where: {
        id: input.sourceId,
        brainId: input.brainId,
      },
      select: { id: true },
    });

    if (!source) {
      throw new SourceNotFoundError();
    }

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
      sourceId: source.id,
      brainId: input.brainId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.trigger ? { trigger: input.trigger } : {}),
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
      items: pageRows.map(mapProcessingRunListItem),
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
