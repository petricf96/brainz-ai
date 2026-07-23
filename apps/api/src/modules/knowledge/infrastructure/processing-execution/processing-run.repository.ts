import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import type { ProcessSourceResult } from "../../application/processing-execution/process-source.result";
import type { ProcessingErrorCode } from "../../application/processing-execution/processing-execution.errors";
import {
  PROCESSING_RUN_FAILED_AUDIT_ACTION,
  PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
} from "../../../audit/application/audit-actions";
import { AuditWriter } from "../../../audit/application/audit-writer";

export type ClaimedProcessingRun = {
  id: string;
  sourceId: string;
  brainId: string;
  status: "RUNNING";
  trigger: string;
  requestedById: string | null;
  attemptNumber: number;
  startedAt: Date;
  executionToken: string;
  previousStatus: "PENDING" | "RUNNING";
};

type ClaimedProcessingRunRow = {
  id: string;
  source_id: string;
  brain_id: string;
  status: string;
  trigger: string;
  requested_by_id: string | null;
  attempt_number: number;
  started_at: Date;
  execution_token: string;
  previous_status: string;
};

@Injectable()
export class ProcessingRunRepository {
  private readonly logger = new Logger(ProcessingRunRepository.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditWriter: AuditWriter,
  ) {}

  async claimBatch(options: {
    batchSize: number;
    leaseDurationMs: number;
    workerId: string;
  }): Promise<ClaimedProcessingRun[]> {
    const now = new Date();
    const leaseExpiresAt = new Date(now.getTime() + options.leaseDurationMs);

    const rows = await this.prisma.$queryRaw<ClaimedProcessingRunRow[]>(
      Prisma.sql`
        WITH candidates AS (
          SELECT
            id,
            status AS previous_status
          FROM processing_runs
          WHERE (
            status = CAST('PENDING' AS processing_run_status)
            OR (
              status = CAST('RUNNING' AS processing_run_status)
              AND lease_expires_at IS NOT NULL
              AND lease_expires_at <= ${now}
            )
          )
          ORDER BY created_at ASC
          LIMIT ${options.batchSize}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE processing_runs AS run
        SET
          status = CAST('RUNNING' AS processing_run_status),
          started_at = COALESCE(run.started_at, ${now}),
          locked_at = ${now},
          locked_by = ${options.workerId},
          lease_expires_at = ${leaseExpiresAt},
          execution_token = gen_random_uuid(),
          updated_at = ${now}
        FROM candidates
        WHERE run.id = candidates.id
        RETURNING
          run.id,
          run.source_id,
          run.brain_id,
          run.status,
          run.trigger,
          run.requested_by_id,
          run.attempt_number,
          run.started_at,
          run.execution_token,
          candidates.previous_status
      `,
    );

    return rows.map((row) => {
      const previousStatus =
        row.previous_status === "RUNNING" ? "RUNNING" : "PENDING";

      if (previousStatus === "RUNNING") {
        this.logger.warn(
          `Reclaimed stale ProcessingRun ${row.id} for worker ${options.workerId}`,
        );
      }

      return {
        id: row.id,
        sourceId: row.source_id,
        brainId: row.brain_id,
        status: "RUNNING" as const,
        trigger: row.trigger,
        requestedById: row.requested_by_id,
        attemptNumber: row.attempt_number,
        startedAt: row.started_at,
        executionToken: row.execution_token,
        previousStatus,
      };
    });
  }

  async finalizeSuccess(options: {
    runId: string;
    executionToken: string;
    sourceId: string;
    brainId: string;
    organizationId: string;
    attemptNumber: number;
    result: ProcessSourceResult;
  }): Promise<boolean> {
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.processingRun.updateMany({
        where: {
          id: options.runId,
          status: "RUNNING",
          executionToken: options.executionToken,
        },
        data: {
          status: "SUCCEEDED",
          completedAt: now,
          failedAt: null,
          errorCode: null,
          errorMessage: null,
          provider: options.result.provider,
          model: options.result.model,
          lockedAt: null,
          lockedBy: null,
          leaseExpiresAt: null,
          executionToken: null,
        },
      });

      if (updated.count === 0) {
        return false;
      }

      if (options.result.proposals.length > 0) {
        await tx.knowledgeProposal.createMany({
          data: options.result.proposals.map((proposal, ordinal) => ({
            organizationId: options.organizationId,
            brainId: options.brainId,
            sourceId: options.sourceId,
            processingRunId: options.runId,
            ordinal,
            type: proposal.type,
            status: "PENDING_REVIEW",
            title: proposal.title,
            content: proposal.content,
            confidence: proposal.confidence,
            reviewedById: null,
            reviewedAt: null,
            rejectionReason: null,
          })),
        });
      }

      await this.auditWriter.write(tx, {
        action: PROCESSING_RUN_SUCCEEDED_AUDIT_ACTION,
        actor: {
          type: "SYSTEM",
        },
        scope: {
          organizationId: options.organizationId,
          brainId: options.brainId,
        },
        resource: {
          type: "processing-run",
          id: options.runId,
        },
        outcome: "SUCCESS",
        metadata: {
          sourceId: options.sourceId,
          attemptNumber: options.attemptNumber,
          provider: options.result.provider,
          model: options.result.model,
          proposalCount: options.result.proposals.length,
        },
      });

      return true;
    });
  }

  async finalizeFailure(options: {
    runId: string;
    executionToken: string;
    sourceId: string;
    brainId: string;
    organizationId: string;
    attemptNumber: number;
    errorCode: ProcessingErrorCode;
    errorMessage: string;
    provider?: string | null;
    model?: string | null;
  }): Promise<boolean> {
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.processingRun.updateMany({
        where: {
          id: options.runId,
          status: "RUNNING",
          executionToken: options.executionToken,
        },
        data: {
          status: "FAILED",
          failedAt: now,
          completedAt: null,
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
          provider: options.provider ?? null,
          model: options.model ?? null,
          lockedAt: null,
          lockedBy: null,
          leaseExpiresAt: null,
          executionToken: null,
        },
      });

      if (updated.count === 0) {
        return false;
      }

      await this.auditWriter.write(tx, {
        action: PROCESSING_RUN_FAILED_AUDIT_ACTION,
        actor: {
          type: "SYSTEM",
        },
        scope: {
          organizationId: options.organizationId,
          brainId: options.brainId,
        },
        resource: {
          type: "processing-run",
          id: options.runId,
        },
        outcome: "FAILURE",
        metadata: {
          sourceId: options.sourceId,
          attemptNumber: options.attemptNumber,
          errorCode: options.errorCode,
        },
      });

      return true;
    });
  }
}
