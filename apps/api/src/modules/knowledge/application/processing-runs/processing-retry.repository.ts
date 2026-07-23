import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Prisma as PrismaNamespace } from "@prisma/client";
import {
  ProcessingRetryConflictError,
  ProcessingRunNotFoundError,
  ProcessingRunNotLatestError,
  ProcessingRunNotRetryableError,
} from "./processing-retry.errors";
import { SourceNotFoundError } from "../../knowledge.errors";

type LockedSourceRow = {
  id: string;
  brain_id: string;
  organization_id: string;
};

type TargetProcessingRun = {
  id: string;
  sourceId: string;
  brainId: string;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  attemptNumber: number;
  errorCode: string | null;
  errorMessage: string | null;
  updatedAt: Date;
};

@Injectable()
export class ProcessingRetryRepository {
  async lockSourceForUpdate(
    tx: PrismaNamespace.TransactionClient,
    sourceId: string,
    brainId: string,
  ): Promise<LockedSourceRow | null> {
    const rows = await tx.$queryRaw<LockedSourceRow[]>(Prisma.sql`
      SELECT
        s.id,
        s.brain_id,
        b.organization_id
      FROM sources s
      INNER JOIN brains b ON b.id = s.brain_id
      WHERE s.id = ${sourceId}::uuid
        AND s.brain_id = ${brainId}::uuid
      FOR UPDATE OF s
    `);

    return rows[0] ?? null;
  }

  async findScopedProcessingRun(
    tx: PrismaNamespace.TransactionClient,
    input: {
      processingRunId: string;
      sourceId: string;
      brainId: string;
    },
  ): Promise<TargetProcessingRun | null> {
    return tx.processingRun.findFirst({
      where: {
        id: input.processingRunId,
        sourceId: input.sourceId,
        brainId: input.brainId,
      },
      select: {
        id: true,
        sourceId: true,
        brainId: true,
        status: true,
        attemptNumber: true,
        errorCode: true,
        errorMessage: true,
        updatedAt: true,
      },
    });
  }

  async findLatestProcessingRun(
    tx: PrismaNamespace.TransactionClient,
    sourceId: string,
  ): Promise<{ id: string; status: TargetProcessingRun["status"] } | null> {
    return tx.processingRun.findFirst({
      where: { sourceId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        status: true,
      },
    });
  }

  async countActiveProcessingRuns(
    tx: PrismaNamespace.TransactionClient,
    sourceId: string,
  ): Promise<number> {
    return tx.processingRun.count({
      where: {
        sourceId,
        status: {
          in: ["PENDING", "RUNNING"],
        },
      },
    });
  }

  async getMaxAttemptNumber(
    tx: PrismaNamespace.TransactionClient,
    sourceId: string,
  ): Promise<number> {
    const aggregate = await tx.processingRun.aggregate({
      where: { sourceId },
      _max: { attemptNumber: true },
    });

    return aggregate._max.attemptNumber ?? 0;
  }

  assertSourceLocked(source: LockedSourceRow | null): LockedSourceRow {
    if (!source) {
      throw new SourceNotFoundError();
    }

    return source;
  }

  assertTargetFound(
    run: TargetProcessingRun | null,
  ): TargetProcessingRun {
    if (!run) {
      throw new ProcessingRunNotFoundError();
    }

    return run;
  }

  assertTargetIsLatest(
    targetId: string,
    latest: { id: string; status: TargetProcessingRun["status"] } | null,
  ): { id: string; status: TargetProcessingRun["status"] } {
    if (!latest || latest.id !== targetId) {
      throw new ProcessingRunNotLatestError();
    }

    return latest;
  }

  assertLatestIsRetryable(
    status: TargetProcessingRun["status"],
  ): asserts status is "FAILED" | "CANCELLED" {
    if (status !== "FAILED" && status !== "CANCELLED") {
      throw new ProcessingRunNotRetryableError(
        `Processing run with status ${status} cannot be retried`,
      );
    }
  }

  assertNoActiveRuns(activeCount: number): void {
    if (activeCount > 0) {
      throw new ProcessingRetryConflictError(
        "An active ProcessingRun already exists for this Source",
      );
    }
  }

  mapUniqueConstraintConflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ProcessingRetryConflictError(
        "Processing retry conflicted with an existing ProcessingRun constraint",
      );
    }

    throw error;
  }
}
