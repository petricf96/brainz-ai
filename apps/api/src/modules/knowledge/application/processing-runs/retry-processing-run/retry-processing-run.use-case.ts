import { Injectable } from "@nestjs/common";
import { PROCESSING_RUN_RETRIED_AUDIT_ACTION } from "../../../../audit/application/audit-actions";
import { AuditWriter } from "../../../../audit/application/audit-writer";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import { ProcessingRetryRepository } from "../processing-retry.repository";
import type { RetryProcessingRunInput } from "./retry-processing-run.input";
import type { RetryProcessingRunResult } from "./retry-processing-run.result";

@Injectable()
export class RetryProcessingRunUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
    private readonly auditWriter: AuditWriter,
    private readonly processingRetryRepository: ProcessingRetryRepository,
  ) {}

  async execute(
    input: RetryProcessingRunInput,
  ): Promise<RetryProcessingRunResult> {
    await this.brainAccessPolicy.requireEditorAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const lockedSource =
          this.processingRetryRepository.assertSourceLocked(
            await this.processingRetryRepository.lockSourceForUpdate(
              tx,
              input.sourceId,
              input.brainId,
            ),
          );

        const target = this.processingRetryRepository.assertTargetFound(
          await this.processingRetryRepository.findScopedProcessingRun(tx, {
            processingRunId: input.processingRunId,
            sourceId: lockedSource.id,
            brainId: lockedSource.brain_id,
          }),
        );

        const latest = this.processingRetryRepository.assertTargetIsLatest(
          target.id,
          await this.processingRetryRepository.findLatestProcessingRun(
            tx,
            lockedSource.id,
          ),
        );

        this.processingRetryRepository.assertLatestIsRetryable(latest.status);

        this.processingRetryRepository.assertNoActiveRuns(
          await this.processingRetryRepository.countActiveProcessingRuns(
            tx,
            lockedSource.id,
          ),
        );

        const nextAttemptNumber =
          (await this.processingRetryRepository.getMaxAttemptNumber(
            tx,
            lockedSource.id,
          )) + 1;

        const created = await tx.processingRun.create({
          data: {
            sourceId: lockedSource.id,
            brainId: lockedSource.brain_id,
            status: "PENDING",
            trigger: "MANUAL_RETRY",
            requestedById: input.actorUserId,
            attemptNumber: nextAttemptNumber,
          },
          select: {
            id: true,
            sourceId: true,
            status: true,
            trigger: true,
            attemptNumber: true,
            createdAt: true,
          },
        });

        await this.auditWriter.write(tx, {
          action: PROCESSING_RUN_RETRIED_AUDIT_ACTION,
          actor: {
            type: "USER",
            id: input.actorUserId,
          },
          scope: {
            organizationId: lockedSource.organization_id,
            brainId: lockedSource.brain_id,
          },
          resource: {
            type: "processing-run",
            id: created.id,
          },
          outcome: "SUCCESS",
          metadata: {
            sourceId: lockedSource.id,
            previousProcessingRunId: target.id,
            previousStatus: target.status,
            attemptNumber: created.attemptNumber,
          },
        });

        return {
          processingRun: {
            id: created.id,
            sourceId: created.sourceId,
            status: "PENDING",
            trigger: "MANUAL_RETRY",
            attemptNumber: created.attemptNumber,
            createdAt: created.createdAt.toISOString(),
          },
        };
      });
    } catch (error) {
      this.processingRetryRepository.mapUniqueConstraintConflict(error);
    }
  }
}
