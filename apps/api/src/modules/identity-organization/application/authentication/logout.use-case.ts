import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { AuditWriter } from "../../../audit/application/audit-writer";
import { RefreshSessionRepository } from "../../infrastructure/authentication/refresh-session.repository";
import { USER_LOGGED_OUT_AUDIT_ACTION } from "./authentication-audit-actions";
import { RefreshTokenService } from "./refresh-token.port";

export type LogoutInput = {
  rawRefreshToken: string | undefined | null;
};

export type LogoutResult = {
  sessionFound: boolean;
};

@Injectable()
export class LogoutUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly refreshSessions: RefreshSessionRepository,
    private readonly auditWriter: AuditWriter,
  ) {}

  async execute(input: LogoutInput): Promise<LogoutResult> {
    if (
      typeof input.rawRefreshToken !== "string" ||
      input.rawRefreshToken.length === 0
    ) {
      return { sessionFound: false };
    }

    const tokenHash = this.refreshTokenService.hash(input.rawRefreshToken);
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const session = await this.refreshSessions.findByTokenHashForUpdate(
        tx,
        tokenHash,
      );

      if (!session) {
        return { sessionFound: false };
      }

      if (session.revokedAt === null) {
        await this.refreshSessions.revokeSession(tx, {
          sessionId: session.id,
          reason: "LOGOUT",
          now,
        });

        await this.auditWriter.write(tx, {
          action: USER_LOGGED_OUT_AUDIT_ACTION,
          actor: {
            type: "USER",
            id: session.userId,
          },
          resource: {
            type: "refresh-session",
            id: session.id,
          },
          outcome: "SUCCESS",
          metadata: {
            sessionId: session.id,
            familyId: session.familyId,
            revokeReason: "LOGOUT",
          },
        });

        return { sessionFound: true };
      }

      return { sessionFound: true };
    });
  }
}
