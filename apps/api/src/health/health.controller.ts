import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { HealthResponse } from "@brainz/contracts";
import { PrismaService } from "../infrastructure/database/prisma.service";
import { Public } from "../modules/identity-organization/presentation/auth/public.decorator";

@Controller("health")
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async getHealth(): Promise<HealthResponse> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;

      return {
        status: "ok",
        service: "brainz-api",
        database: "connected",
      };
    } catch (error) {
      this.logger.error(
        "Database health check failed",
        error instanceof Error ? error.message : "Unknown error",
      );

      throw new HttpException(
        {
          status: "error",
          service: "brainz-api",
          database: "disconnected",
        } satisfies HealthResponse,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
