import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { DatabaseModule } from "../database/database.module";
import { OUTBOX_HANDLERS } from "./application/outbox-handlers.token";
import { OutboxHandlerRegistry } from "./application/outbox-handler.registry";
import { OutboxRepository } from "./persistence/outbox.repository";
import { OutboxWriter } from "./persistence/outbox.writer";
import {
  OUTBOX_CONFIG,
  resolveOutboxConfig,
  type OutboxConfig,
} from "./processing/outbox.config";
import { OutboxProcessor } from "./processing/outbox.processor";

@Module({
  imports: [DatabaseModule, ConfigModule],
  providers: [
    {
      provide: OUTBOX_HANDLERS,
      useValue: [],
    },
    {
      provide: OUTBOX_CONFIG,
      useFactory: (configService: ConfigService): OutboxConfig =>
        resolveOutboxConfig({
          OUTBOX_PROCESSOR_ENABLED: configService.get<string>(
            "OUTBOX_PROCESSOR_ENABLED",
          ),
          OUTBOX_POLL_INTERVAL_MS: configService.get<string>(
            "OUTBOX_POLL_INTERVAL_MS",
          ),
          OUTBOX_BATCH_SIZE: configService.get<string>("OUTBOX_BATCH_SIZE"),
          OUTBOX_MAX_ATTEMPTS: configService.get<string>("OUTBOX_MAX_ATTEMPTS"),
          OUTBOX_LOCK_TIMEOUT_MS: configService.get<string>(
            "OUTBOX_LOCK_TIMEOUT_MS",
          ),
        }),
      inject: [ConfigService],
    },
    OutboxWriter,
    OutboxRepository,
    OutboxHandlerRegistry,
    OutboxProcessor,
  ],
  exports: [OutboxWriter, OutboxHandlerRegistry, OutboxProcessor, OUTBOX_CONFIG],
})
export class OutboxModule {}
