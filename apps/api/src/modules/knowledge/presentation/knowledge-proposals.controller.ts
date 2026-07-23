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
  ApproveKnowledgeProposalResponse,
  GetKnowledgeProposalResponse,
  ListKnowledgeProposalsResponse,
  RejectKnowledgeProposalResponse,
} from "@brainz/contracts";
import type { AuthenticatedActor } from "../../identity-organization/application/authentication/authenticated-actor";
import { CurrentActor } from "../../identity-organization/presentation/auth/current-actor.decorator";
import {
  BrainAccessDeniedError,
  BrainArchivedError,
  BrainNotFoundError,
} from "../../brain-management/application/access/brain-access.errors";
import { ApproveKnowledgeProposalUseCase } from "../application/knowledge-proposals/approve-knowledge-proposal/approve-knowledge-proposal.use-case";
import { GetKnowledgeProposalUseCase } from "../application/knowledge-proposals/get-knowledge-proposal/get-knowledge-proposal.use-case";
import { ListKnowledgeProposalsUseCase } from "../application/knowledge-proposals/list-knowledge-proposals/list-knowledge-proposals.use-case";
import { RejectKnowledgeProposalUseCase } from "../application/knowledge-proposals/reject-knowledge-proposal/reject-knowledge-proposal.use-case";
import {
  InvalidKnowledgeProposalCursorError,
  InvalidKnowledgeProposalReviewInputError,
  KnowledgeProposalNotFoundError,
  KnowledgeProposalReviewConflictError,
  KnowledgeProposalReviewInvariantError,
} from "../knowledge.errors";
import { ApproveKnowledgeProposalDto } from "./dto/approve-knowledge-proposal.dto";
import { GetKnowledgeProposalQueryDto } from "./dto/get-knowledge-proposal-query.dto";
import { ListKnowledgeProposalsQueryDto } from "./dto/list-knowledge-proposals-query.dto";
import { RejectKnowledgeProposalDto } from "./dto/reject-knowledge-proposal.dto";

@Controller("brains/:brainId/knowledge-proposals")
export class KnowledgeProposalsController {
  private readonly logger = new Logger(KnowledgeProposalsController.name);

  constructor(
    private readonly listKnowledgeProposalsUseCase: ListKnowledgeProposalsUseCase,
    private readonly getKnowledgeProposalUseCase: GetKnowledgeProposalUseCase,
    private readonly approveKnowledgeProposalUseCase: ApproveKnowledgeProposalUseCase,
    private readonly rejectKnowledgeProposalUseCase: RejectKnowledgeProposalUseCase,
  ) {}

  @Get()
  async listKnowledgeProposals(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() query: ListKnowledgeProposalsQueryDto,
  ): Promise<ListKnowledgeProposalsResponse> {
    try {
      return await this.listKnowledgeProposalsUseCase.execute({
        brainId,
        actorUserId: actor.userId,
        status: query.status,
        type: query.type,
        sourceId: query.sourceId,
        processingRunId: query.processingRunId,
        cursor: query.cursor,
        limit: query.limit,
      });
    } catch (error) {
      this.mapError(error, "list knowledge proposals");
    }
  }

  @Get(":proposalId")
  async getKnowledgeProposal(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("proposalId", new ParseUUIDPipe({ version: "4" }))
    proposalId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Query() _query: GetKnowledgeProposalQueryDto,
  ): Promise<GetKnowledgeProposalResponse> {
    try {
      return await this.getKnowledgeProposalUseCase.execute({
        brainId,
        proposalId,
        actorUserId: actor.userId,
      });
    } catch (error) {
      this.mapError(error, "get knowledge proposal");
    }
  }

  @Post(":proposalId/approve")
  @HttpCode(HttpStatus.OK)
  async approveKnowledgeProposal(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("proposalId", new ParseUUIDPipe({ version: "4" }))
    proposalId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() body: ApproveKnowledgeProposalDto,
  ): Promise<ApproveKnowledgeProposalResponse> {
    try {
      return await this.approveKnowledgeProposalUseCase.execute({
        brainId,
        proposalId,
        actorUserId: actor.userId,
        expectedUpdatedAt: body.expectedUpdatedAt,
        title: body.title,
        content: body.content,
      });
    } catch (error) {
      this.mapError(error, "approve knowledge proposal");
    }
  }

  @Post(":proposalId/reject")
  @HttpCode(HttpStatus.OK)
  async rejectKnowledgeProposal(
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
    @Param("proposalId", new ParseUUIDPipe({ version: "4" }))
    proposalId: string,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() body: RejectKnowledgeProposalDto,
  ): Promise<RejectKnowledgeProposalResponse> {
    try {
      return await this.rejectKnowledgeProposalUseCase.execute({
        brainId,
        proposalId,
        actorUserId: actor.userId,
        expectedUpdatedAt: body.expectedUpdatedAt,
        reason: body.reason,
      });
    } catch (error) {
      this.mapError(error, "reject knowledge proposal");
    }
  }

  private mapError(error: unknown, action: string): never {
    if (
      error instanceof InvalidKnowledgeProposalCursorError ||
      error instanceof InvalidKnowledgeProposalReviewInputError
    ) {
      throw new BadRequestException(error.message);
    }

    if (error instanceof KnowledgeProposalNotFoundError) {
      throw new NotFoundException(error.message);
    }

    if (error instanceof KnowledgeProposalReviewConflictError) {
      throw new ConflictException(error.message);
    }

    if (error instanceof KnowledgeProposalReviewInvariantError) {
      this.logger.error(
        `Invariant error during ${action}`,
        error.message,
      );
      throw new InternalServerErrorException();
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
