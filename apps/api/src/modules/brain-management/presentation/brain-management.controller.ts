import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Post,
} from "@nestjs/common";
import type { CreateBrainResponse } from "@brainz/contracts";
import type { AuthenticatedActor } from "../../identity-organization/application/authentication/authenticated-actor";
import { CurrentActor } from "../../identity-organization/presentation/auth/current-actor.decorator";
import { CreateBrainUseCase } from "../application/create-brain/create-brain.use-case";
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

  constructor(private readonly createBrainUseCase: CreateBrainUseCase) {}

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
