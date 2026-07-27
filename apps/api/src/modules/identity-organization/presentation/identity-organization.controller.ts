import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Post,
} from "@nestjs/common";
import type {
  CreateOrganizationResponse,
  ListOrganizationsResponse,
} from "@brainz/contracts";
import type { AuthenticatedActor } from "../application/authentication/authenticated-actor";
import { CreateOrganizationUseCase } from "../application/create-organization/create-organization.use-case";
import { ListAccessibleOrganizationsUseCase } from "../application/list-accessible-organizations/list-accessible-organizations.use-case";
import { OwnerUserNotFoundError } from "../identity-organization.errors";
import { CurrentActor } from "./auth/current-actor.decorator";
import { CreateOrganizationRequest } from "./dto/create-organization.request";

@Controller()
export class IdentityOrganizationController {
  private readonly logger = new Logger(IdentityOrganizationController.name);

  constructor(
    private readonly createOrganizationUseCase: CreateOrganizationUseCase,
    private readonly listAccessibleOrganizationsUseCase: ListAccessibleOrganizationsUseCase,
  ) {}

  @Get("organizations")
  @HttpCode(HttpStatus.OK)
  async listOrganizations(
    @CurrentActor() actor: AuthenticatedActor,
  ): Promise<ListOrganizationsResponse> {
    try {
      return await this.listAccessibleOrganizationsUseCase.execute({
        actorUserId: actor.userId,
      });
    } catch (error) {
      this.logger.error(
        "Unexpected error during organization list",
        error instanceof Error ? error.message : "Unknown error",
      );
      throw new InternalServerErrorException();
    }
  }

  @Post("organizations")
  @HttpCode(HttpStatus.CREATED)
  async createOrganization(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() body: CreateOrganizationRequest,
  ): Promise<CreateOrganizationResponse> {
    try {
      return await this.createOrganizationUseCase.execute({
        name: body.name,
        ownerUserId: actor.userId,
      });
    } catch (error) {
      if (error instanceof OwnerUserNotFoundError) {
        throw new NotFoundException(error.message);
      }

      this.logger.error(
        "Unexpected error during organization creation",
        error instanceof Error ? error.message : "Unknown error",
      );
      throw new InternalServerErrorException();
    }
  }
}
