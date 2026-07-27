import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import type { ProcessingEngine } from "../../application/processing-execution/processing-engine";
import { PROCESSING_ENGINE } from "../../application/processing-execution/processing-engine.token";
import {
  BRAIN_NOT_ACTIVE,
  INVALID_PROCESSING_RESULT,
  InvalidProcessingResultError,
  PROCESSING_ENGINE_ERROR,
  PROCESSING_TIMEOUT,
  ProcessingEngineMappedError,
  ProcessingTimeoutError,
  ProcessingValidationError,
  SOURCE_NOT_ACTIVE,
  SOURCE_NOT_FOUND,
  SOURCE_SCOPE_MISMATCH,
  type ProcessingErrorCode,
} from "../../application/processing-execution/processing-execution.errors";
import { validateProcessSourceResult } from "../../application/processing-execution/process-source.result";
import type { ProcessSourceResult } from "../../application/processing-execution/process-source.result";
import { sanitizeProcessingError } from "./processing-error-sanitizer";
import {
  PROCESSING_EXECUTOR_CONFIG,
  type ProcessingExecutorConfig,
} from "./processing-executor.config";
import {
  ProcessingRunRepository,
  type ClaimedProcessingRun,
} from "./processing-run.repository";
import { createProcessingWorkerId } from "./processing-worker-id";

type LoadedSourceContext = {
  content: string;
  organizationId: string;
};

@Injectable()
export class ProcessingRunExecutor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProcessingRunExecutor.name);
  private readonly workerId = createProcessingWorkerId();
  private intervalHandle: NodeJS.Timeout | undefined;
  private tickInProgress = false;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: ProcessingRunRepository,
    @Inject(PROCESSING_EXECUTOR_CONFIG)
    private readonly config: ProcessingExecutorConfig,
    @Optional()
    @Inject(PROCESSING_ENGINE)
    private readonly engine: ProcessingEngine | null,
  ) {}

  get isPolling(): boolean {
    return this.intervalHandle !== undefined;
  }

  get workerIdValue(): string {
    return this.workerId;
  }

  onModuleInit(): void {
    if (this.config.executorEnabled) {
      if (!this.engine) {
        throw new Error(
          "PROCESSING_EXECUTOR_ENABLED is true but no ProcessingEngine is registered",
        );
      }

      this.logger.log(
        `Processing executor starting (worker=${this.workerId}, intervalMs=${this.config.pollIntervalMs}, batchSize=${this.config.batchSize})`,
      );

      this.intervalHandle = setInterval(() => {
        void this.pollOnce();
      }, this.config.pollIntervalMs);
      return;
    }

    this.logger.warn(
      "Processing executor is disabled (PROCESSING_EXECUTOR_ENABLED=false); PENDING ProcessingRuns will not be claimed",
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;

    if (this.intervalHandle !== undefined) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = undefined;
    }

    this.logger.log("Processing executor stopped");
  }

  async pollOnce(): Promise<void> {
    if (this.stopped || this.tickInProgress) {
      return;
    }

    this.tickInProgress = true;

    try {
      await this.processBatch();
    } catch (error) {
      this.logger.error(
        "Unexpected processing executor poll failure",
        error instanceof Error ? error.message : "Unknown error",
      );
    } finally {
      this.tickInProgress = false;
    }
  }

  async processBatch(): Promise<void> {
    if (!this.engine) {
      throw new Error("No ProcessingEngine is registered");
    }

    const claimed = await this.repository.claimBatch({
      batchSize: this.config.batchSize,
      leaseDurationMs: this.config.leaseDurationMs,
      workerId: this.workerId,
    });

    if (claimed.length === 0) {
      return;
    }

    this.logger.log(
      `ProcessingRun claimed ${claimed.length} run(s) (worker=${this.workerId})`,
    );

    for (const run of claimed) {
      this.logger.log(
        `ProcessingRun claim id=${run.id} sourceId=${run.sourceId} brainId=${run.brainId} previousStatus=${run.previousStatus} attempt=${run.attemptNumber}`,
      );
      await this.processClaimedRun(run, this.engine);
    }
  }

  private async processClaimedRun(
    run: ClaimedProcessingRun,
    engine: ProcessingEngine,
  ): Promise<void> {
    let organizationId: string | undefined;
    let result: ProcessSourceResult | undefined;

    try {
      const context = await this.loadAndValidateSource(run);
      organizationId = context.organizationId;

      this.logger.log(
        `ProcessingRun invoking provider runId=${run.id} sourceId=${run.sourceId}`,
      );

      result = await this.executeWithTimeout(engine, {
        processingRunId: run.id,
        sourceId: run.sourceId,
        brainId: run.brainId,
        sourceType: "PLAIN_TEXT",
        content: context.content,
      });
    } catch (error) {
      const mapped = this.mapFailure(error);
      this.logger.warn(
        `ProcessingRun failure runId=${run.id} errorCode=${mapped.errorCode} message=${mapped.errorMessage}`,
      );

      if (!organizationId) {
        organizationId = await this.resolveOrganizationId(run.brainId);
      }

      if (!organizationId) {
        this.logger.error(
          `Unable to resolve organization for failed ProcessingRun ${run.id}; skipping terminal audit/finalize`,
        );
        return;
      }

      const finalized = await this.repository.finalizeFailure({
        runId: run.id,
        executionToken: run.executionToken,
        sourceId: run.sourceId,
        brainId: run.brainId,
        organizationId,
        attemptNumber: run.attemptNumber,
        errorCode: mapped.errorCode,
        errorMessage: mapped.errorMessage,
      });

      if (!finalized) {
        this.logger.warn(
          `Lost ownership while finalizing ProcessingRun ${run.id} as FAILED`,
        );
        return;
      }

      this.logger.warn(
        `ProcessingRun finalized FAILED runId=${run.id} errorCode=${mapped.errorCode}`,
      );
      return;
    }

    const finalized = await this.repository.finalizeSuccess({
      runId: run.id,
      executionToken: run.executionToken,
      sourceId: run.sourceId,
      brainId: run.brainId,
      organizationId: organizationId!,
      attemptNumber: run.attemptNumber,
      result,
    });

    if (!finalized) {
      this.logger.warn(
        `Lost ownership while finalizing ProcessingRun ${run.id} as SUCCEEDED`,
      );
      return;
    }

    this.logger.log(
      `ProcessingRun finalized SUCCEEDED runId=${run.id} provider=${result.provider} model=${result.model} proposals=${result.proposals.length}`,
    );
  }

  private async executeWithTimeout(
    engine: ProcessingEngine,
    input: {
      processingRunId: string;
      sourceId: string;
      brainId: string;
      sourceType: "PLAIN_TEXT";
      content: string;
    },
  ) {
    const processPromise = engine.process(input).then(
      (result) => {
        try {
          return validateProcessSourceResult(result);
        } catch (error) {
          throw new InvalidProcessingResultError(
            error instanceof Error ? error.message : "Invalid processing result",
          );
        }
      },
      (error: unknown) => {
        throw error;
      },
    );

    let timeoutHandle: NodeJS.Timeout | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new ProcessingTimeoutError());
      }, this.config.executionTimeoutMs);
    });

    try {
      return await Promise.race([processPromise, timeoutPromise]);
    } finally {
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }

      // Prevent unhandled rejection when a timed-out engine call settles late.
      void processPromise.then(
        () => undefined,
        (error: unknown) => {
          this.logger.debug(
            `Ignoring late ProcessingEngine settlement for run ${input.processingRunId}: ${sanitizeProcessingError(error)}`,
          );
        },
      );
    }
  }

  private async loadAndValidateSource(
    run: ClaimedProcessingRun,
  ): Promise<LoadedSourceContext> {
    const source = await this.prisma.source.findUnique({
      where: { id: run.sourceId },
      select: {
        id: true,
        brainId: true,
        type: true,
        status: true,
        content: true,
        brain: {
          select: {
            id: true,
            status: true,
            organizationId: true,
          },
        },
      },
    });

    if (!source) {
      throw new ProcessingValidationError(
        SOURCE_NOT_FOUND,
        "Source not found for ProcessingRun",
      );
    }

    if (source.status !== "ACTIVE") {
      throw new ProcessingValidationError(
        SOURCE_NOT_ACTIVE,
        "Source is not active",
      );
    }

    if (source.type !== "PLAIN_TEXT") {
      throw new ProcessingValidationError(
        SOURCE_SCOPE_MISMATCH,
        "Source type is not PLAIN_TEXT",
      );
    }

    if (source.brainId !== run.brainId || source.brain.id !== run.brainId) {
      throw new ProcessingValidationError(
        SOURCE_SCOPE_MISMATCH,
        "Source brainId does not match ProcessingRun",
      );
    }

    if (source.brain.status !== "ACTIVE") {
      throw new ProcessingValidationError(
        BRAIN_NOT_ACTIVE,
        "Brain is not active",
      );
    }

    return {
      content: source.content,
      organizationId: source.brain.organizationId,
    };
  }

  private async resolveOrganizationId(
    brainId: string,
  ): Promise<string | undefined> {
    const brain = await this.prisma.brain.findUnique({
      where: { id: brainId },
      select: { organizationId: true },
    });

    return brain?.organizationId;
  }

  private mapFailure(error: unknown): {
    errorCode: ProcessingErrorCode;
    errorMessage: string;
  } {
    if (error instanceof ProcessingValidationError) {
      return {
        errorCode: error.code,
        errorMessage: sanitizeProcessingError(error),
      };
    }

    if (error instanceof ProcessingTimeoutError) {
      return {
        errorCode: PROCESSING_TIMEOUT,
        errorMessage: sanitizeProcessingError(error),
      };
    }

    if (error instanceof InvalidProcessingResultError) {
      return {
        errorCode: INVALID_PROCESSING_RESULT,
        errorMessage: sanitizeProcessingError(error),
      };
    }

    if (error instanceof ProcessingEngineMappedError) {
      return {
        errorCode: error.code,
        errorMessage: sanitizeProcessingError(error),
      };
    }

    this.logger.error(
      "Unexpected ProcessingEngine failure",
      error instanceof Error ? error.stack : undefined,
    );

    return {
      errorCode: PROCESSING_ENGINE_ERROR,
      errorMessage: sanitizeProcessingError(error),
    };
  }
}
