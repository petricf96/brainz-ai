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
import {
  REFRESH_SESSION_ROTATED_AUDIT_ACTION,
  REFRESH_TOKEN_REUSE_DETECTED_AUDIT_ACTION,
} from "./authentication-audit-actions";
import {
  InvalidRefreshTokenError,
  RefreshTokenReusedError,
  UserNotAvailableError,
} from "./authentication.errors";
import { RefreshTokenService } from "./refresh-token.port";

export type RefreshSessionInput = {
  rawRefreshToken: string | undefined | null;
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type RefreshSessionResult = AuthTokensResponse & {
  refreshToken: string;
};

@Injectable()
export class RefreshSessionUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshSessions: RefreshSessionRepository,
    private readonly auditWriter: AuditWriter,
    @Inject(AUTH_CONFIG) private readonly authConfig: AuthConfig,
  ) {}

  async execute(input: RefreshSessionInput): Promise<RefreshSessionResult> {
    if (
      typeof input.rawRefreshToken !== "string" ||
      input.rawRefreshToken.length === 0
    ) {
      throw new InvalidRefreshTokenError();
    }

    const presentedHash = this.refreshTokenService.hash(input.rawRefreshToken);
    const { rawToken, tokenHash } = this.refreshTokenService.generate();
    const expiresAt = new Date(
      Date.now() + this.authConfig.refreshTokenTtlSeconds * 1_000,
    );
    const now = new Date();

    // NOTE: reuse-detection revocation and its audit record must be committed
    // even though this refresh attempt itself ultimately fails. Throwing from
    // inside `$transaction` would roll back those writes along with
    // everything else, silently defeating the "reuse revokes the whole
    // family" guarantee. So the callback below never throws: it returns a
    // discriminated outcome, the transaction always commits, and the
    // captured error (if any) is only re-thrown after commit.
    const outcome = await this.prisma.$transaction(async (tx) => {
      const current = this.refreshSessions.requireSession(
        await this.refreshSessions.findByTokenHashForUpdate(
          tx,
          presentedHash,
        ),
      );

      try {
        this.refreshSessions.assertSessionUsable(current, now);
      } catch (error) {
        if (error instanceof RefreshTokenReusedError) {
          await this.refreshSessions.revokeFamily(tx, {
            familyId: current.familyId,
            reason: "REUSE_DETECTED",
            now,
          });

          await this.auditWriter.write(tx, {
            action: REFRESH_TOKEN_REUSE_DETECTED_AUDIT_ACTION,
            actor: {
              type: "USER",
              id: current.userId,
            },
            resource: {
              type: "refresh-session",
              id: current.id,
            },
            outcome: "FAILURE",
            metadata: {
              sessionId: current.id,
              familyId: current.familyId,
              revokeReason: "REUSE_DETECTED",
            },
          });
        }

        return { failed: true as const, error };
      }

      const user = await tx.user.findUnique({
        where: { id: current.userId },
      });

      if (!user) {
        return { failed: true as const, error: new UserNotAvailableError() };
      }

      const replacement = await this.refreshSessions.create(tx, {
        userId: user.id,
        tokenHash,
        familyId: current.familyId,
        parentSessionId: current.id,
        expiresAt,
        userAgent: input.userAgent ?? current.userAgent,
        ipAddress: input.ipAddress ?? current.ipAddress,
      });

      await this.refreshSessions.markRotated(tx, {
        currentSessionId: current.id,
        replacementSessionId: replacement.id,
        now,
      });

      await this.auditWriter.write(tx, {
        action: REFRESH_SESSION_ROTATED_AUDIT_ACTION,
        actor: {
          type: "USER",
          id: user.id,
        },
        resource: {
          type: "refresh-session",
          id: replacement.id,
        },
        outcome: "SUCCESS",
        metadata: {
          sessionId: replacement.id,
          familyId: replacement.familyId,
          parentSessionId: current.id,
        },
      });

      const issued = this.accessTokenService.issue({
        userId: user.id,
        sessionId: replacement.id,
      });

      return {
        failed: false as const,
        result: {
          accessToken: issued.accessToken,
          accessTokenExpiresAt: issued.accessTokenExpiresAt.toISOString(),
          user: {
            id: user.id,
            email: user.email,
            displayName: user.displayName,
            createdAt: user.createdAt.toISOString(),
          },
          refreshToken: rawToken,
        },
      };
    });

    if (outcome.failed) {
      throw outcome.error;
    }

    return outcome.result;
  }
}
