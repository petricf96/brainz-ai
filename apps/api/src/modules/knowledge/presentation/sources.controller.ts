import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import type {
  GetSourceResponse,
  ListSourceProcessingRunsResponse,
  ListSourcesResponse,
  RetryProcessingRunResponse,
  SubmitPlainTextSourceResponse,
} from "@brainz/contracts";
import type { AuthenticatedActor } from "../../identity-organization/application/authentication/authenticated-actor";
import { CurrentActor } from "../../identity-organization/presentation/auth/current-actor.decorator";
import {
  BrainAccessDeniedError,
  BrainArchivedError,
  BrainNotFoundError,
} from "../../brain-management/application/access/brain-access.errors";
import {
  ProcessingRetryConflictError,
  ProcessingRunNotFoundError,
  ProcessingRunNotLatestError,
  ProcessingRunNotRetryableError,
} from "../application/processing-runs/processing-retry.errors";
import { RetryProcessingRunUseCase } from "../application/processing-runs/retry-processing-run/retry-processing-run.use-case";
import { GetSourceUseCase } from "../application/sources/get-source/get-source.use-case";
import { ListSourceProcessingRunsUseCase } from "../application/sources/list-source-processing-runs/list-source-processing-runs.use-case";
import { ListSourcesUseCase } from "../application/sources/list-sources/list-sources.use-case";
import { SubmitPlainTextSourceUseCase } from "../application/submit-plain-text-source/submit-plain-text-source.use-case";
import {
  InvalidProcessingRunCursorError,
  InvalidSourceContentError,
  InvalidSourceCursorError,
  SourceNotFoundError,
} from "../knowledge.errors";
import { GetSourceQueryDto } from "./dto/get-source-query.dto";
import { ListSourceProcessingRunsQueryDto } from "./dto/list-source-processing-runs-query.dto";
import { ListSourcesQueryDto } from "./dto/list-sources-query.dto";
import { SubmitPlainTextSourceRequest } from "./dto/submit-plain-text-source.request";

@Controller("brains/:brainId/sources")
export class SourcesController {
  private readonly logger = new Logger(SourcesController.name);

  constructor(
    private readonly submitPlainTextSourceUseCase: SubmitPlainTextSourceUseCase,
    private readonly listSourcesUseCase: ListSourcesUseCase,
    private readonly getSourceUseCase: GetSourceUseCase,
    private readonly listSourceProcessingRunsUseCase: ListSourceProcessingRunsUseCase,
    private readonly retryProcessingRunUseCase: RetryProcessingRunUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async submitPlainTextSource(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() body: SubmitPlainTextSourceRequest,
  ): Promise<SubmitPlainTextSourceResponse> {
    try {
      return await this.submitPlainTextSourceUseCase.execute({
        brainId,
        actorUserId: actor.userId,
        title: body.title,
        content: body.content,
      });
    } catch (error) {
      this.mapError(error, "source submission");
    }
  }

  @Get()
  async listSources(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() query: ListSourcesQueryDto,
  ): Promise<ListSourcesResponse> {
    try {
      return await this.listSourcesUseCase.execute({
        brainId,
        actorUserId: actor.userId,
        status: query.status,
        type: query.type,
        submittedById: query.submittedById,
        processingStatus: query.processingStatus,
        cursor: query.cursor,
        limit: query.limit,
      });
    } catch (error) {
      this.mapError(error, "list sources");
    }
  }

  @Get(":sourceId")
  async getSource(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("sourceId", new ParseUUIDPipe({ version: "4" })) sourceId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() _query: GetSourceQueryDto,
  ): Promise<GetSourceResponse> {
    try {
      return await this.getSourceUseCase.execute({
        brainId,
        sourceId,
        actorUserId: actor.userId,
      });
    } catch (error) {
      this.mapError(error, "get source");
    }
  }

  @Get(":sourceId/processing-runs")
  async listSourceProcessingRuns(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("sourceId", new ParseUUIDPipe({ version: "4" })) sourceId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() query: ListSourceProcessingRunsQueryDto,
  ): Promise<ListSourceProcessingRunsResponse> {
    try {
      return await this.listSourceProcessingRunsUseCase.execute({
        brainId,
        sourceId,
        actorUserId: actor.userId,
        status: query.status,
        trigger: query.trigger,
        cursor: query.cursor,
        limit: query.limit,
      });
    } catch (error) {
      this.mapError(error, "list source processing runs");
    }
  }

  @Post(":sourceId/processing-runs/:processingRunId/retry")
  @HttpCode(HttpStatus.CREATED)
  async retryProcessingRun(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("sourceId", new ParseUUIDPipe({ version: "4" })) sourceId: string,
    @Param("processingRunId", new ParseUUIDPipe({ version: "4" }))
    processingRunId: string,
    @CurrentActor() actor: AuthenticatedActor,
  ): Promise<RetryProcessingRunResponse> {
    try {
      return await this.retryProcessingRunUseCase.execute({
        brainId,
        sourceId,
        processingRunId,
        actorUserId: actor.userId,
      });
    } catch (error) {
      this.mapError(error, "retry processing run");
    }
  }

  private mapError(error: unknown, action: string): never {
    if (
      error instanceof InvalidSourceContentError ||
      error instanceof InvalidSourceCursorError ||
      error instanceof InvalidProcessingRunCursorError
    ) {
      throw new BadRequestException(error.message);
    }

    if (
      error instanceof SourceNotFoundError ||
      error instanceof ProcessingRunNotFoundError
    ) {
      throw new NotFoundException(error.message);
    }

    if (error instanceof BrainNotFoundError) {
      throw new NotFoundException(error.message);
    }

    if (
      error instanceof BrainArchivedError ||
      error instanceof ProcessingRunNotRetryableError ||
      error instanceof ProcessingRunNotLatestError ||
      error instanceof ProcessingRetryConflictError
    ) {
      throw new ConflictException(error.message);
    }

    if (error instanceof BrainAccessDeniedError) {
      throw new ForbiddenException(error.message);
    }

    this.logger.error(
      `Unexpected error during ${action}`,
      error instanceof Error ? error.message : "Unknown error",
    );
    throw new InternalServerErrorException();
  }
}
