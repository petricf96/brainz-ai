import {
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
} from "@nestjs/common";
import type {
  CreateBrainResponse,
  GetBrainResponse,
  ListOrganizationBrainsResponse,
} from "@brainz/contracts";
import type { AuthenticatedActor } from "../../identity-organization/application/authentication/authenticated-actor";
import { CurrentActor } from "../../identity-organization/presentation/auth/current-actor.decorator";
import { CreateBrainUseCase } from "../application/create-brain/create-brain.use-case";
import { GetAccessibleBrainUseCase } from "../application/get-accessible-brain/get-accessible-brain.use-case";
import { ListAccessibleBrainsUseCase } from "../application/list-accessible-brains/list-accessible-brains.use-case";
import { BrainNotFoundError } from "../application/access/brain-access.errors";
import {
  InsufficientOrganizationRoleError,
  OrganizationArchivedError,
  OrganizationMembershipRequiredError,
  OrganizationNotFoundError,
} from "../brain-management.errors";
import { CreateBrainRequest } from "./dto/create-brain.request";

@Controller()
export class BrainManagementController {
  private readonly logger = new Logger(BrainManagementController.name);

  constructor(
    private readonly createBrainUseCase: CreateBrainUseCase,
    private readonly listAccessibleBrainsUseCase: ListAccessibleBrainsUseCase,
    private readonly getAccessibleBrainUseCase: GetAccessibleBrainUseCase,
  ) {}

  @Get("organizations/:organizationId/brains")
  @HttpCode(HttpStatus.OK)
  async listOrganizationBrains(
    @CurrentActor() actor: AuthenticatedActor,
    @Param("organizationId", new ParseUUIDPipe({ version: "4" }))
    organizationId: string,
  ): Promise<ListOrganizationBrainsResponse> {
    try {
      return await this.listAccessibleBrainsUseCase.execute({
        organizationId,
        actorUserId: actor.userId,
      });
    } catch (error) {
      if (error instanceof OrganizationNotFoundError) {
        // Inaccessible and missing organizations both 404 (anti-enumeration).
        throw new NotFoundException(error.message);
      }

      this.logger.error(
        "Unexpected error during organization brain list",
        error instanceof Error ? error.message : "Unknown error",
      );
      throw new InternalServerErrorException();
    }
  }

  @Get("brains/:brainId")
  @HttpCode(HttpStatus.OK)
  async getBrain(
    @CurrentActor() actor: AuthenticatedActor,
    @Param("brainId", new ParseUUIDPipe({ version: "4" })) brainId: string,
  ): Promise<GetBrainResponse> {
    try {
      return await this.getAccessibleBrainUseCase.execute({
        brainId,
        actorUserId: actor.userId,
      });
    } catch (error) {
      if (error instanceof BrainNotFoundError) {
        // Missing and inaccessible brains both 404 (anti-enumeration).
        throw new NotFoundException(error.message);
      }

      this.logger.error(
        "Unexpected error during brain detail",
        error instanceof Error ? error.message : "Unknown error",
      );
      throw new InternalServerErrorException();
    }
  }

  @Post("brains")
  @HttpCode(HttpStatus.CREATED)
  async createBrain(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() body: CreateBrainRequest,
  ): Promise<CreateBrainResponse> {
    try {
      return await this.createBrainUseCase.execute({
        organizationId: body.organizationId,
        actorUserId: actor.userId,
        name: body.name,
      });
    } catch (error) {
      if (error instanceof OrganizationNotFoundError) {
        throw new NotFoundException(error.message);
      }

      if (error instanceof OrganizationArchivedError) {
        throw new ConflictException(error.message);
      }

      if (
        error instanceof OrganizationMembershipRequiredError ||
        error instanceof InsufficientOrganizationRoleError
      ) {
        throw new ForbiddenException(error.message);
      }

      this.logger.error(
        "Unexpected error during brain creation",
        error instanceof Error ? error.message : "Unknown error",
      );
      throw new InternalServerErrorException();
    }
  }
}
