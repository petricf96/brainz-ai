import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { RefreshSessionRepository } from "../../infrastructure/authentication/refresh-session.repository";
import { AccessTokenService } from "./access-token.port";
import type { AuthenticatedActor } from "./authenticated-actor";
import {
  AuthenticationRequiredError,
  InvalidAccessTokenError,
  UserNotAvailableError,
} from "./authentication.errors";

@Injectable()
export class AuthenticateRequestUseCase {
  constructor(
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshSessions: RefreshSessionRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(authorizationHeader?: string): Promise<AuthenticatedActor> {
    if (
      typeof authorizationHeader !== "string" ||
      authorizationHeader.trim().length === 0
    ) {
      throw new AuthenticationRequiredError();
    }

    const [scheme, token] = authorizationHeader.split(" ");

    if (scheme !== "Bearer" || !token) {
      throw new InvalidAccessTokenError();
    }

    const claims = this.accessTokenService.verify(token);

    const session = await this.refreshSessions.findById(claims.sid);

    if (!session) {
      throw new InvalidAccessTokenError("Access token session is invalid");
    }

    this.refreshSessions.assertSessionActiveForAccess(session);

    if (session.userId !== claims.sub) {
      throw new InvalidAccessTokenError();
    }

    const user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true },
    });

    if (!user) {
      throw new UserNotAvailableError();
    }

    return {
      userId: claims.sub,
      sessionId: claims.sid,
    };
  }
}
