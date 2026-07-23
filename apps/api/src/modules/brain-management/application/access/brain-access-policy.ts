import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import {
  BrainAccessDeniedError,
  BrainArchivedError,
  BrainNotFoundError,
} from "./brain-access.errors";
import type {
  BrainAccessContext,
  RequireBrainAccessInput,
  RequireEditorAccessInput,
  RequireViewerAccessInput,
} from "./brain-access.types";

const EDITOR_BRAIN_ROLES = new Set(["ADMIN", "EDITOR"]);
const VIEWER_BRAIN_ROLES = new Set(["ADMIN", "EDITOR", "VIEWER"]);

@Injectable()
export class BrainAccessPolicy {
  constructor(private readonly prisma: PrismaService) {}

  async requireEditorAccess(
    input: RequireEditorAccessInput,
  ): Promise<BrainAccessContext> {
    return this.requireBrainAccess(input, EDITOR_BRAIN_ROLES);
  }

  async requireViewerAccess(
    input: RequireViewerAccessInput,
  ): Promise<BrainAccessContext> {
    return this.requireBrainAccess(input, VIEWER_BRAIN_ROLES);
  }

  private async requireBrainAccess(
    input: RequireBrainAccessInput,
    allowedBrainRoles: Set<string>,
  ): Promise<BrainAccessContext> {
    const brain = await this.prisma.brain.findUnique({
      where: { id: input.brainId },
      select: {
        id: true,
        organizationId: true,
        status: true,
      },
    });

    if (!brain) {
      throw new BrainNotFoundError();
    }

    if (brain.status === "ARCHIVED") {
      throw new BrainArchivedError();
    }

    const organizationMembership =
      await this.prisma.organizationMembership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: brain.organizationId,
            userId: input.actorUserId,
          },
        },
        select: {
          role: true,
        },
      });

    if (organizationMembership?.role === "OWNER") {
      return {
        brainId: brain.id,
        organizationId: brain.organizationId,
        actorUserId: input.actorUserId,
      };
    }

    const brainMembership = await this.prisma.brainMembership.findUnique({
      where: {
        brainId_userId: {
          brainId: brain.id,
          userId: input.actorUserId,
        },
      },
      select: {
        role: true,
      },
    });

    if (!brainMembership || !allowedBrainRoles.has(brainMembership.role)) {
      throw new BrainAccessDeniedError();
    }

    return {
      brainId: brain.id,
      organizationId: brain.organizationId,
      actorUserId: input.actorUserId,
    };
  }
}
