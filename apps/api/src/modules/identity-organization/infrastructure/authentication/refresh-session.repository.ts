import { Injectable } from "@nestjs/common";
import { Prisma, type RefreshSession } from "@prisma/client";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import {
  InvalidRefreshTokenError,
  RefreshSessionExpiredError,
  RefreshSessionRevokedError,
  RefreshTokenReusedError,
} from "../../application/authentication/authentication.errors";

export type RefreshSessionClientMeta = {
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type CreateRefreshSessionInput = {
  userId: string;
  tokenHash: string;
  familyId: string;
  parentSessionId?: string | null;
  expiresAt: Date;
  userAgent?: string | null;
  ipAddress?: string | null;
};

@Injectable()
export class RefreshSessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    tx: Prisma.TransactionClient,
    input: CreateRefreshSessionInput,
  ): Promise<RefreshSession> {
    return tx.refreshSession.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        familyId: input.familyId,
        parentSessionId: input.parentSessionId ?? null,
        expiresAt: input.expiresAt,
        userAgent: input.userAgent ?? null,
        ipAddress: input.ipAddress ?? null,
      },
    });
  }

  async findByTokenHashForUpdate(
    tx: Prisma.TransactionClient,
    tokenHash: string,
  ): Promise<RefreshSession | null> {
    const rows = await tx.$queryRaw<RefreshSession[]>`
      SELECT
        id,
        user_id AS "userId",
        token_hash AS "tokenHash",
        family_id AS "familyId",
        parent_session_id AS "parentSessionId",
        replaced_by_session_id AS "replacedBySessionId",
        created_at AS "createdAt",
        expires_at AS "expiresAt",
        last_used_at AS "lastUsedAt",
        revoked_at AS "revokedAt",
        revoke_reason AS "revokeReason",
        user_agent AS "userAgent",
        ip_address AS "ipAddress"
      FROM refresh_sessions
      WHERE token_hash = ${tokenHash}
      FOR UPDATE
    `;

    return rows[0] ?? null;
  }

  async findById(sessionId: string): Promise<RefreshSession | null> {
    return this.prisma.refreshSession.findUnique({
      where: { id: sessionId },
    });
  }

  async markRotated(
    tx: Prisma.TransactionClient,
    input: {
      currentSessionId: string;
      replacementSessionId: string;
      now: Date;
    },
  ): Promise<void> {
    await tx.refreshSession.update({
      where: { id: input.currentSessionId },
      data: {
        revokedAt: input.now,
        revokeReason: "ROTATED",
        replacedBySessionId: input.replacementSessionId,
        lastUsedAt: input.now,
      },
    });
  }

  async revokeSession(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      reason: string;
      now: Date;
    },
  ): Promise<void> {
    await tx.refreshSession.updateMany({
      where: {
        id: input.sessionId,
        revokedAt: null,
      },
      data: {
        revokedAt: input.now,
        revokeReason: input.reason,
      },
    });
  }

  async revokeFamily(
    tx: Prisma.TransactionClient,
    input: {
      familyId: string;
      reason: string;
      now: Date;
    },
  ): Promise<void> {
    await tx.refreshSession.updateMany({
      where: {
        familyId: input.familyId,
        revokedAt: null,
      },
      data: {
        revokedAt: input.now,
        revokeReason: input.reason,
      },
    });
  }

  assertSessionUsable(session: RefreshSession, now = new Date()): void {
    if (session.replacedBySessionId !== null || session.revokeReason === "ROTATED") {
      throw new RefreshTokenReusedError();
    }

    if (session.revokedAt !== null) {
      throw new RefreshSessionRevokedError();
    }

    if (session.expiresAt.getTime() <= now.getTime()) {
      throw new RefreshSessionExpiredError();
    }
  }

  assertSessionActiveForAccess(
    session: RefreshSession,
    now = new Date(),
  ): void {
    if (session.revokedAt !== null) {
      throw new RefreshSessionRevokedError();
    }

    if (session.expiresAt.getTime() <= now.getTime()) {
      throw new RefreshSessionExpiredError();
    }
  }

  requireSession(session: RefreshSession | null): RefreshSession {
    if (!session) {
      throw new InvalidRefreshTokenError();
    }

    return session;
  }
}
