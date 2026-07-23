import { Injectable } from "@nestjs/common";
import type { GetCurrentUserResponse } from "@brainz/contracts";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import type { AuthenticatedActor } from "./authenticated-actor";
import { UserNotAvailableError } from "./authentication.errors";

@Injectable()
export class GetCurrentUserUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(actor: AuthenticatedActor): Promise<GetCurrentUserResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.userId },
    });

    if (!user) {
      throw new UserNotAvailableError();
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt.toISOString(),
      },
    };
  }
}
