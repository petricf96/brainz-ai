import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { sanitizeSensitiveError } from "../../sensitive-error/sanitize-sensitive-error";
import { OutboxHandlerRegistry } from "../application/outbox-handler.registry";
import type { OutboxMessageEnvelope } from "../application/outbox-message-envelope";
import { OutboxRepository } from "../persistence/outbox.repository";
import { OUTBOX_CONFIG, type OutboxConfig } from "./outbox.config";
import { calculateOutboxRetryDelayMs } from "./outbox.retry-policy";
import { createOutboxWorkerId } from "./outbox.worker-id";

@Injectable()
export class OutboxProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxProcessor.name);
  private readonly workerId = createOutboxWorkerId();
  private intervalHandle: NodeJS.Timeout | undefined;
  private tickInProgress = false;
  private stopped = false;

  constructor(
    private readonly repository: OutboxRepository,
    private readonly handlerRegistry: OutboxHandlerRegistry,
    @Inject(OUTBOX_CONFIG) private readonly config: OutboxConfig,
  ) {}

  get isPolling(): boolean {
    return this.intervalHandle !== undefined;
  }

  get workerIdValue(): string {
    return this.workerId;
  }

  onModuleInit(): void {
    if (!this.config.processorEnabled) {
      this.logger.log("Outbox processor is disabled");
      return;
    }

    this.logger.log(
      `Outbox processor starting (worker=${this.workerId}, intervalMs=${this.config.pollIntervalMs}, batchSize=${this.config.batchSize})`,
    );

    this.intervalHandle = setInterval(() => {
      void this.pollOnce();
    }, this.config.pollIntervalMs);
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;

    if (this.intervalHandle !== undefined) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = undefined;
    }

    this.logger.log("Outbox processor stopped");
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
        "Unexpected outbox poll failure",
        sanitizeSensitiveError(error),
      );
    } finally {
      this.tickInProgress = false;
    }
  }

  async processBatch(): Promise<void> {
    const messages = await this.repository.claimBatch({
      batchSize: this.config.batchSize,
      lockTimeoutMs: this.config.lockTimeoutMs,
      workerId: this.workerId,
    });

    if (messages.length === 0) {
      return;
    }

    this.logger.log(
      `Outbox claimed ${messages.length} message(s) (worker=${this.workerId})`,
    );

    for (const message of messages) {
      this.logger.log(
        `Outbox processing message id=${message.id} event=${message.eventName} attempt=${message.attempts} aggregate=${message.aggregateType}/${message.aggregateId}`,
      );
      await this.processMessage(message);
    }
  }

  private async processMessage(message: OutboxMessageEnvelope): Promise<void> {
    const handler = this.handlerRegistry.get(message.eventName);

    if (!handler) {
      await this.handleFailure(
        message,
        new Error(
          `No outbox handler registered for event "${message.eventName}"`,
        ),
      );
      return;
    }

    try {
      await handler.handle(message);
      const finalized = await this.repository.markProcessed({
        messageId: message.id,
        workerId: this.workerId,
      });

      if (!finalized) {
        this.logger.warn(
          `Lost ownership while finalizing Outbox message ${message.id} (${message.eventName}) as PROCESSED`,
        );
        return;
      }

      this.logger.log(
        `Outbox message processed successfully id=${message.id} event=${message.eventName}`,
      );
    } catch (error) {
      await this.handleFailure(message, error);
    }
  }

  private async handleFailure(
    message: OutboxMessageEnvelope,
    error: unknown,
  ): Promise<void> {
    const lastError = sanitizeSensitiveError(error);
    const delayMs = calculateOutboxRetryDelayMs(message.attempts);
    const availableAt = new Date(Date.now() + delayMs);

    const nextStatus = await this.repository.markFailed({
      messageId: message.id,
      workerId: this.workerId,
      attempts: message.attempts,
      maxAttempts: this.config.maxAttempts,
      lastError,
      availableAt,
    });

    if (nextStatus === null) {
      this.logger.warn(
        `Lost ownership while finalizing Outbox message ${message.id} (${message.eventName}) as FAILED`,
      );
      return;
    }

    this.logger.warn(
      `Outbox message ${message.id} (${message.eventName}) failed attempt ${message.attempts}; status=${nextStatus}`,
    );
  }
}
