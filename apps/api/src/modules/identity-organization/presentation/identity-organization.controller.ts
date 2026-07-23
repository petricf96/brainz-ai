import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Post,
} from "@nestjs/common";
import type { CreateOrganizationResponse } from "@brainz/contracts";
import type { AuthenticatedActor } from "../application/authentication/authenticated-actor";
import { CreateOrganizationUseCase } from "../application/create-organization/create-organization.use-case";
import { OwnerUserNotFoundError } from "../identity-organization.errors";
import { CurrentActor } from "./auth/current-actor.decorator";
import { CreateOrganizationRequest } from "./dto/create-organization.request";

@Controller()
export class IdentityOrganizationController {
  private readonly logger = new Logger(IdentityOrganizationController.name);

  constructor(
    private readonly createOrganizationUseCase: CreateOrganizationUseCase,
  ) {}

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
