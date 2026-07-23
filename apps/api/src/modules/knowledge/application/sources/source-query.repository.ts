import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type {
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import {
  mapSourceListItem,
  type SourceListQueryRow,
} from "./source-query.mapper";
import type { SourceListItem } from "@brainz/contracts";

export type ListSourcesQueryParams = {
  brainId: string;
  status: SourceStatus;
  type?: SourceType;
  submittedById?: string;
  processingStatus?: SourceProcessingStatusFilter;
  cursor?: {
    createdAt: Date;
    id: string;
  } | null;
  limit: number;
};

@Injectable()
export class SourceQueryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listSourcesWithLatestProcessing(
    params: ListSourcesQueryParams,
  ): Promise<SourceListItem[]> {
    const rows = await this.prisma.$queryRaw<SourceListQueryRow[]>(Prisma.sql`
      SELECT
        s.id,
        s.type,
        s.status,
        s.title,
        s.content,
        s.submitted_by_id,
        s.created_at,
        latest.id AS latest_run_id,
        latest.status AS latest_status,
        latest.trigger AS latest_trigger,
        latest.attempt_number AS latest_attempt_number,
        latest.provider AS latest_provider,
        latest.model AS latest_model,
        latest.completed_at AS latest_completed_at,
        COALESCE(pc.proposal_count, 0)::int AS proposal_count
      FROM sources s
      LEFT JOIN LATERAL (
        SELECT
          pr.id,
          pr.status,
          pr.trigger,
          pr.attempt_number,
          pr.provider,
          pr.model,
          pr.completed_at
        FROM processing_runs pr
        WHERE pr.source_id = s.id
        ORDER BY pr.created_at DESC, pr.id DESC
        LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS proposal_count
        FROM knowledge_proposals kp
        WHERE kp.processing_run_id = latest.id
      ) pc ON true
      WHERE s.brain_id = ${params.brainId}::uuid
        AND s.status = ${params.status}::source_status
        AND (
          ${params.type ?? null}::text IS NULL
          OR s.type = ${params.type ?? null}::source_type
        )
        AND (
          ${params.submittedById ?? null}::uuid IS NULL
          OR s.submitted_by_id = ${params.submittedById ?? null}::uuid
        )
        AND (
          ${params.processingStatus ?? null}::text IS NULL
          OR (
            ${params.processingStatus ?? null}::text = 'NOT_PROCESSED'
            AND latest.id IS NULL
          )
          OR (
            ${params.processingStatus ?? null}::text <> 'NOT_PROCESSED'
            AND latest.status::text = ${params.processingStatus ?? null}::text
          )
        )
        AND (
          ${params.cursor?.createdAt ?? null}::timestamptz IS NULL
          OR s.created_at < ${params.cursor?.createdAt ?? null}::timestamptz
          OR (
            s.created_at = ${params.cursor?.createdAt ?? null}::timestamptz
            AND s.id < ${params.cursor?.id ?? null}::uuid
          )
        )
      ORDER BY s.created_at DESC, s.id DESC
      LIMIT ${params.limit}
    `);

    return rows.map(mapSourceListItem);
  }
}
