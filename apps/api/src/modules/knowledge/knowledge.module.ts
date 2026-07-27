import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { OutboxModule } from "../../infrastructure/outbox/outbox.module";
import { AuditModule } from "../audit/audit.module";
import { BrainManagementModule } from "../brain-management/brain-management.module";
import { PROCESSING_ENGINE } from "./application/processing-execution/processing-engine.token";
import type { ProcessingEngine } from "./application/processing-execution/processing-engine";
import { SubmitPlainTextSourceUseCase } from "./application/submit-plain-text-source/submit-plain-text-source.use-case";
import { ApproveKnowledgeProposalUseCase } from "./application/knowledge-proposals/approve-knowledge-proposal/approve-knowledge-proposal.use-case";
import { GetKnowledgeProposalUseCase } from "./application/knowledge-proposals/get-knowledge-proposal/get-knowledge-proposal.use-case";
import { ListKnowledgeProposalsUseCase } from "./application/knowledge-proposals/list-knowledge-proposals/list-knowledge-proposals.use-case";
import { RejectKnowledgeProposalUseCase } from "./application/knowledge-proposals/reject-knowledge-proposal/reject-knowledge-proposal.use-case";
import { GetMemoryUseCase } from "./application/memories/get-memory/get-memory.use-case";
import { ListMemoriesUseCase } from "./application/memories/list-memories/list-memories.use-case";
import { GetSourceUseCase } from "./application/sources/get-source/get-source.use-case";
import { ListSourceProcessingRunsUseCase } from "./application/sources/list-source-processing-runs/list-source-processing-runs.use-case";
import { ListSourcesUseCase } from "./application/sources/list-sources/list-sources.use-case";
import { SourceQueryRepository } from "./application/sources/source-query.repository";
import { GetBrainProcessingRunUseCase } from "./application/processing-runs/get-brain-processing-run/get-brain-processing-run.use-case";
import { ListBrainProcessingRunsUseCase } from "./application/processing-runs/list-brain-processing-runs/list-brain-processing-runs.use-case";
import { ProcessingRetryRepository } from "./application/processing-runs/processing-retry.repository";
import { RetryProcessingRunUseCase } from "./application/processing-runs/retry-processing-run/retry-processing-run.use-case";
import {
  createSdkGeminiInteractionsClient,
  GEMINI_INTERACTIONS_CLIENT,
  type GeminiInteractionsClient,
} from "./infrastructure/gemini/gemini-client.factory";
import {
  GEMINI_CONFIG,
  resolveGeminiConfig,
  resolveProcessingEngineProvider,
  type GeminiConfig,
} from "./infrastructure/gemini/gemini.config";
import { GeminiProcessingEngine } from "./infrastructure/gemini/gemini-processing-engine";
import {
  PROCESSING_EXECUTOR_CONFIG,
  resolveProcessingExecutorConfig,
  type ProcessingExecutorConfig,
} from "./infrastructure/processing-execution/processing-executor.config";
import { ProcessingRunExecutor } from "./infrastructure/processing-execution/processing-run.executor";
import { ProcessingRunRepository } from "./infrastructure/processing-execution/processing-run.repository";
import { SourceSubmittedV1Handler } from "./integration/source-submitted-v1.handler";
import { KnowledgeProposalsController } from "./presentation/knowledge-proposals.controller";
import { MemoriesController } from "./presentation/memories.controller";
import { ProcessingRunsController } from "./presentation/processing-runs.controller";
import { SourcesController } from "./presentation/sources.controller";

@Module({
  imports: [
    DatabaseModule,
    OutboxModule,
    AuditModule,
    BrainManagementModule,
    ConfigModule,
  ],
  controllers: [
    SourcesController,
    ProcessingRunsController,
    KnowledgeProposalsController,
    MemoriesController,
  ],
  providers: [
    SubmitPlainTextSourceUseCase,
    ListKnowledgeProposalsUseCase,
    GetKnowledgeProposalUseCase,
    ApproveKnowledgeProposalUseCase,
    RejectKnowledgeProposalUseCase,
    ListMemoriesUseCase,
    GetMemoryUseCase,
    SourceQueryRepository,
    ListSourcesUseCase,
    GetSourceUseCase,
    ListSourceProcessingRunsUseCase,
    ListBrainProcessingRunsUseCase,
    GetBrainProcessingRunUseCase,
    ProcessingRetryRepository,
    RetryProcessingRunUseCase,
    SourceSubmittedV1Handler,
    {
      provide: PROCESSING_EXECUTOR_CONFIG,
      useFactory: (configService: ConfigService): ProcessingExecutorConfig =>
        resolveProcessingExecutorConfig({
          PROCESSING_EXECUTOR_ENABLED: configService.get<string>(
            "PROCESSING_EXECUTOR_ENABLED",
          ),
          PROCESSING_POLL_INTERVAL_MS: configService.get<string>(
            "PROCESSING_POLL_INTERVAL_MS",
          ),
          PROCESSING_BATCH_SIZE: configService.get<string>(
            "PROCESSING_BATCH_SIZE",
          ),
          PROCESSING_LEASE_DURATION_MS: configService.get<string>(
            "PROCESSING_LEASE_DURATION_MS",
          ),
          PROCESSING_EXECUTION_TIMEOUT_MS: configService.get<string>(
            "PROCESSING_EXECUTION_TIMEOUT_MS",
          ),
        }),
      inject: [ConfigService],
    },
    {
      provide: GEMINI_CONFIG,
      useFactory: (
        configService: ConfigService,
        executorConfig: ProcessingExecutorConfig,
      ): GeminiConfig => {
        resolveProcessingEngineProvider(
          configService.get<string>("PROCESSING_ENGINE_PROVIDER"),
        );

        return resolveGeminiConfig(
          {
            GEMINI_API_KEY: configService.get<string>("GEMINI_API_KEY"),
            GEMINI_MODEL: configService.get<string>("GEMINI_MODEL"),
            GEMINI_REQUEST_TIMEOUT_MS: configService.get<string>(
              "GEMINI_REQUEST_TIMEOUT_MS",
            ),
            GEMINI_MAX_OUTPUT_TOKENS: configService.get<string>(
              "GEMINI_MAX_OUTPUT_TOKENS",
            ),
            GEMINI_MAX_PROPOSALS: configService.get<string>(
              "GEMINI_MAX_PROPOSALS",
            ),
          },
          {
            requireApiKey: executorConfig.executorEnabled,
            executionTimeoutMs: executorConfig.executionTimeoutMs,
          },
        );
      },
      inject: [ConfigService, PROCESSING_EXECUTOR_CONFIG],
    },
    {
      provide: GEMINI_INTERACTIONS_CLIENT,
      useFactory: (
        geminiConfig: GeminiConfig,
      ): GeminiInteractionsClient | null =>
        createSdkGeminiInteractionsClient(geminiConfig),
      inject: [GEMINI_CONFIG],
    },
    {
      provide: PROCESSING_ENGINE,
      useFactory: (
        configService: ConfigService,
        executorConfig: ProcessingExecutorConfig,
        geminiConfig: GeminiConfig,
        client: GeminiInteractionsClient | null,
      ): ProcessingEngine | null => {
        resolveProcessingEngineProvider(
          configService.get<string>("PROCESSING_ENGINE_PROVIDER"),
        );

        if (!client || !geminiConfig.apiKey) {
          if (executorConfig.executorEnabled) {
            throw new Error(
              "PROCESSING_EXECUTOR_ENABLED is true but Gemini ProcessingEngine could not be registered",
            );
          }

          return null;
        }

        return new GeminiProcessingEngine(geminiConfig, client);
      },
      inject: [
        ConfigService,
        PROCESSING_EXECUTOR_CONFIG,
        GEMINI_CONFIG,
        GEMINI_INTERACTIONS_CLIENT,
      ],
    },
    ProcessingRunRepository,
    ProcessingRunExecutor,
  ],
  exports: [
    ProcessingRunExecutor,
    ProcessingRunRepository,
    PROCESSING_ENGINE,
    GEMINI_CONFIG,
    GEMINI_INTERACTIONS_CLIENT,
  ],
})
export class KnowledgeModule {}
