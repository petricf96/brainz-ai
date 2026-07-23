import { Injectable } from "@nestjs/common";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { InvalidSourceCursorError } from "../../../knowledge.errors";
import {
  decodeCreatedAtIdCursor,
  encodeCreatedAtIdCursor,
} from "../../shared/created-at-id-cursor";
import { SourceQueryRepository } from "../source-query.repository";
import type { ListSourcesInput } from "./list-sources.input";
import type { ListSourcesResult } from "./list-sources.result";

const DEFAULT_LIMIT = 20;
const DEFAULT_STATUS = "ACTIVE" as const;

@Injectable()
export class ListSourcesUseCase {
  constructor(
    private readonly brainAccessPolicy: BrainAccessPolicy,
    private readonly sourceQueryRepository: SourceQueryRepository,
  ) {}

  async execute(input: ListSourcesInput): Promise<ListSourcesResult> {
    await this.brainAccessPolicy.requireViewerAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    const limit = input.limit ?? DEFAULT_LIMIT;
    const status = input.status ?? DEFAULT_STATUS;
    const cursor = input.cursor
      ? decodeCreatedAtIdCursor(
          input.cursor,
          (message) =>
            new InvalidSourceCursorError(message ?? "Invalid source cursor"),
        )
      : null;

    const rows =
      await this.sourceQueryRepository.listSourcesWithLatestProcessing({
        brainId: input.brainId,
        status,
        type: input.type,
        submittedById: input.submittedById,
        processingStatus: input.processingStatus,
        cursor,
        limit: limit + 1,
      });

    const hasNextPage = rows.length > limit;
    const pageRows = hasNextPage ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];

    return {
      items: pageRows,
      nextCursor:
        hasNextPage && lastRow
          ? encodeCreatedAtIdCursor({
              createdAt: lastRow.createdAt,
              id: lastRow.id,
            })
          : null,
    };
  }
}
