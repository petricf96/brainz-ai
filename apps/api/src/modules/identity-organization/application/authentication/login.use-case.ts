import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { AuthTokensResponse } from "@brainz/contracts";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { AuditWriter } from "../../../audit/application/audit-writer";
import {
  AUTH_CONFIG,
  type AuthConfig,
} from "../../infrastructure/authentication/auth.config";
import { RefreshSessionRepository } from "../../infrastructure/authentication/refresh-session.repository";
import { AccessTokenService } from "./access-token.port";
import { USER_LOGGED_IN_AUDIT_ACTION } from "./authentication-audit-actions";
import { InvalidCredentialsError } from "./authentication.errors";
import { normalizeEmail } from "./authentication.rules";
import { PasswordHasher } from "./password-hasher.port";
import { RefreshTokenService } from "./refresh-token.port";

/**
 * Precomputed Argon2id hash used only to keep verify timing closer for unknown emails.
 * Parameters are embedded in the hash; verification does not depend on live hasher settings.
 */
const UNKNOWN_ACCOUNT_PASSWORD_HASH =
  "$argon2id$v=19$m=8192,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export type LoginInput = {
  email: string;
  password: string;
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type LoginResult = AuthTokensResponse & {
  refreshToken: string;
};

@Injectable()
export class LoginUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshSessions: RefreshSessionRepository,
    private readonly auditWriter: AuditWriter,
    @Inject(AUTH_CONFIG) private readonly authConfig: AuthConfig,
  ) {}

  async execute(input: LoginInput): Promise<LoginResult> {
    const email = normalizeEmail(input.email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { passwordCredential: true },
    });

    const passwordHash =
      user?.passwordCredential?.passwordHash ?? UNKNOWN_ACCOUNT_PASSWORD_HASH;

    const passwordValid = await this.passwordHasher.verify(
      passwordHash,
      input.password,
    );

    if (!user || !user.passwordCredential || !passwordValid) {
      throw new InvalidCredentialsError();
    }

    const { rawToken, tokenHash } = this.refreshTokenService.generate();
    const familyId = randomUUID();
    const expiresAt = new Date(
      Date.now() + this.authConfig.refreshTokenTtlSeconds * 1_000,
    );

    return this.prisma.$transaction(async (tx) => {
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
      });

      if (!currentUser) {
        throw new InvalidCredentialsError();
      }

      const session = await this.refreshSessions.create(tx, {
        userId: currentUser.id,
        tokenHash,
        familyId,
        expiresAt,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
      });

      await this.auditWriter.write(tx, {
        action: USER_LOGGED_IN_AUDIT_ACTION,
        actor: {
          type: "USER",
          id: currentUser.id,
        },
        resource: {
          type: "user",
          id: currentUser.id,
        },
        outcome: "SUCCESS",
        metadata: {
          authenticationMethod: "PASSWORD",
          sessionId: session.id,
          familyId: session.familyId,
        },
      });

      const issued = this.accessTokenService.issue({
        userId: currentUser.id,
        sessionId: session.id,
      });

      return {
        accessToken: issued.accessToken,
        accessTokenExpiresAt: issued.accessTokenExpiresAt.toISOString(),
        user: {
          id: currentUser.id,
          email: currentUser.email,
          displayName: currentUser.displayName,
          createdAt: currentUser.createdAt.toISOString(),
        },
        refreshToken: rawToken,
      };
    });
  }
}
