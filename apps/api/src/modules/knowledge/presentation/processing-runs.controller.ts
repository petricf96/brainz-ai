import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
} from "@nestjs/common";
import type {
  GetBrainProcessingRunResponse,
  ListBrainProcessingRunsResponse,
} from "@brainz/contracts";
import type { AuthenticatedActor } from "../../identity-organization/application/authentication/authenticated-actor";
import { CurrentActor } from "../../identity-organization/presentation/auth/current-actor.decorator";
import {
  BrainAccessDeniedError,
  BrainArchivedError,
  BrainNotFoundError,
} from "../../brain-management/application/access/brain-access.errors";
import { ListBrainProcessingRunsUseCase } from "../application/processing-runs/list-brain-processing-runs/list-brain-processing-runs.use-case";
import { GetBrainProcessingRunUseCase } from "../application/processing-runs/get-brain-processing-run/get-brain-processing-run.use-case";
import { InvalidProcessingRunCursorError } from "../knowledge.errors";
import {
  ProcessingRunNotFoundError,
} from "../application/processing-runs/processing-retry.errors";
import { ListBrainProcessingRunsQueryDto } from "./dto/list-brain-processing-runs-query.dto";

@Controller("brains/:brainId/processing-runs")
export class ProcessingRunsController {
  private readonly logger = new Logger(ProcessingRunsController.name);

  constructor(
    private readonly listBrainProcessingRunsUseCase: ListBrainProcessingRunsUseCase,
    private readonly getBrainProcessingRunUseCase: GetBrainProcessingRunUseCase,
  ) {}

  @Get(":processingRunId")
  async getBrainProcessingRun(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("processingRunId", new ParseUUIDPipe({ version: "4" }))
    processingRunId: string,
    @CurrentActor() actor: AuthenticatedActor,
  ): Promise<GetBrainProcessingRunResponse> {
    try {
      return await this.getBrainProcessingRunUseCase.execute({
        brainId,
        processingRunId,
        actorUserId: actor.userId,
      });
    } catch (error) {
      this.mapError(error, "get brain processing run");
    }
  }

  @Get()
  async listBrainProcessingRuns(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() query: ListBrainProcessingRunsQueryDto,
  ): Promise<ListBrainProcessingRunsResponse> {
    try {
      return await this.listBrainProcessingRunsUseCase.execute({
        brainId,
        actorUserId: actor.userId,
        status: query.status,
        trigger: query.trigger,
        sourceId: query.sourceId,
        provider: query.provider,
        cursor: query.cursor,
        limit: query.limit,
      });
    } catch (error) {
      this.mapError(error, "list brain processing runs");
    }
  }

  private mapError(error: unknown, action: string): never {
    if (error instanceof InvalidProcessingRunCursorError) {
      throw new BadRequestException(error.message);
    }

    if (error instanceof BrainNotFoundError || error instanceof ProcessingRunNotFoundError) {
      throw new NotFoundException(error.message);
    }

    if (error instanceof BrainArchivedError) {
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
