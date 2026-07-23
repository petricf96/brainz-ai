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
  GetMemoryResponse,
  ListMemoriesResponse,
} from "@brainz/contracts";
import type { AuthenticatedActor } from "../../identity-organization/application/authentication/authenticated-actor";
import { CurrentActor } from "../../identity-organization/presentation/auth/current-actor.decorator";
import {
  BrainAccessDeniedError,
  BrainArchivedError,
  BrainNotFoundError,
} from "../../brain-management/application/access/brain-access.errors";
import { GetMemoryUseCase } from "../application/memories/get-memory/get-memory.use-case";
import { ListMemoriesUseCase } from "../application/memories/list-memories/list-memories.use-case";
import {
  InvalidMemoryCursorError,
  MemoryNotFoundError,
} from "../knowledge.errors";
import { GetMemoryQueryDto } from "./dto/get-memory-query.dto";
import { ListMemoriesQueryDto } from "./dto/list-memories-query.dto";

@Controller("brains/:brainId/memories")
export class MemoriesController {
  private readonly logger = new Logger(MemoriesController.name);

  constructor(
    private readonly listMemoriesUseCase: ListMemoriesUseCase,
    private readonly getMemoryUseCase: GetMemoryUseCase,
  ) {}

  @Get()
  async listMemories(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() query: ListMemoriesQueryDto,
  ): Promise<ListMemoriesResponse> {
    try {
      return await this.listMemoriesUseCase.execute({
        brainId,
        actorUserId: actor.userId,
        status: query.status,
        type: query.type,
        sourceId: query.sourceId,
        knowledgeProposalId: query.knowledgeProposalId,
        createdById: query.createdById,
        cursor: query.cursor,
        limit: query.limit,
      });
    } catch (error) {
      this.mapError(error, "list memories");
    }
  }

  @Get(":memoryId")
  async getMemory(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("memoryId", new ParseUUIDPipe({ version: "4" })) memoryId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() _query: GetMemoryQueryDto,
  ): Promise<GetMemoryResponse> {
    try {
      return await this.getMemoryUseCase.execute({
        brainId,
        memoryId,
        actorUserId: actor.userId,
      });
    } catch (error) {
      this.mapError(error, "get memory");
    }
  }

  private mapError(error: unknown, action: string): never {
    if (error instanceof InvalidMemoryCursorError) {
      throw new BadRequestException(error.message);
    }

    if (error instanceof MemoryNotFoundError) {
      throw new NotFoundException(error.message);
    }

    if (error instanceof BrainNotFoundError) {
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
