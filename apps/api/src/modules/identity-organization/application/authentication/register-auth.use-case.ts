import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AuthTokensResponse } from "@brainz/contracts";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { AuditWriter } from "../../../audit/application/audit-writer";
import {
  AUTH_CONFIG,
  type AuthConfig,
} from "../../infrastructure/authentication/auth.config";
import { RefreshSessionRepository } from "../../infrastructure/authentication/refresh-session.repository";
import { AccessTokenService } from "./access-token.port";
import { USER_REGISTERED_AUDIT_ACTION } from "./authentication-audit-actions";
import {
  EmailAlreadyRegisteredError,
  InvalidRegistrationInputError,
} from "./authentication.errors";
import {
  assertPasswordConstraints,
  MAX_DISPLAY_NAME_LENGTH,
  MIN_DISPLAY_NAME_LENGTH,
  normalizeDisplayName,
  normalizeEmail,
} from "./authentication.rules";
import { PasswordHasher } from "./password-hasher.port";
import { RefreshTokenService } from "./refresh-token.port";

export type RegisterAuthInput = {
  email: string;
  password: string;
  displayName: string;
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type RegisterAuthResult = AuthTokensResponse & {
  refreshToken: string;
};

@Injectable()
export class RegisterAuthUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshSessions: RefreshSessionRepository,
    private readonly auditWriter: AuditWriter,
    @Inject(AUTH_CONFIG) private readonly authConfig: AuthConfig,
  ) {}

  async execute(input: RegisterAuthInput): Promise<RegisterAuthResult> {
    const email = normalizeEmail(input.email);
    const displayName = normalizeDisplayName(input.displayName);

    if (email.length === 0) {
      throw new InvalidRegistrationInputError("Email must not be empty");
    }

    if (
      displayName.length < MIN_DISPLAY_NAME_LENGTH ||
      displayName.length > MAX_DISPLAY_NAME_LENGTH
    ) {
      throw new InvalidRegistrationInputError(
        `Display name must be between ${MIN_DISPLAY_NAME_LENGTH} and ${MAX_DISPLAY_NAME_LENGTH} characters`,
      );
    }

    try {
      assertPasswordConstraints(input.password);
    } catch (error) {
      throw new InvalidRegistrationInputError(
        error instanceof Error ? error.message : "Invalid password",
      );
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const { rawToken, tokenHash } = this.refreshTokenService.generate();
    const familyId = randomUUID();
    const expiresAt = new Date(
      Date.now() + this.authConfig.refreshTokenTtlSeconds * 1_000,
    );

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            displayName,
          },
        });

        await tx.passwordCredential.create({
          data: {
            userId: user.id,
            passwordHash,
          },
        });

        const session = await this.refreshSessions.create(tx, {
          userId: user.id,
          tokenHash,
          familyId,
          expiresAt,
          userAgent: input.userAgent,
          ipAddress: input.ipAddress,
        });

        await this.auditWriter.write(tx, {
          action: USER_REGISTERED_AUDIT_ACTION,
          actor: {
            type: "USER",
            id: user.id,
          },
          resource: {
            type: "user",
            id: user.id,
          },
          outcome: "SUCCESS",
          metadata: {
            authenticationMethod: "PASSWORD",
            sessionId: session.id,
            familyId: session.familyId,
          },
        });

        const issued = this.accessTokenService.issue({
          userId: user.id,
          sessionId: session.id,
        });

        return {
          accessToken: issued.accessToken,
          accessTokenExpiresAt: issued.accessTokenExpiresAt.toISOString(),
          user: {
            id: user.id,
            email: user.email,
            displayName: user.displayName,
            createdAt: user.createdAt.toISOString(),
          },
          refreshToken: rawToken,
        };
      });

      return result;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new EmailAlreadyRegisteredError();
      }

      throw error;
    }
  }
}
