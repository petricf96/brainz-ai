import { Injectable } from "@nestjs/common";
import type { BrainAccessRole, GetBrainResponse } from "@brainz/contracts";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { BrainNotFoundError } from "../access/brain-access.errors";
import type { GetAccessibleBrainInput } from "./get-accessible-brain.input";

/**
 * Brain detail for navigation / overview header.
 *
 * Access decision (anti-enumeration):
 * - Missing Brain → BrainNotFoundError (404)
 * - Existing Brain without OWNER or BrainMembership → BrainNotFoundError (404)
 * - Archived Brains are returned when accessible (status ARCHIVED); primary nav
 *   lists exclude them separately.
 *
 * Knowledge routes retain BrainAccessPolicy semantics (403 on deny, 409 archived).
 */
@Injectable()
export class GetAccessibleBrainUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: GetAccessibleBrainInput): Promise<GetBrainResponse> {
    const brain = await this.prisma.brain.findUnique({
      where: { id: input.brainId },
      select: {
        id: true,
        organizationId: true,
        name: true,
        status: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!brain) {
      throw new BrainNotFoundError();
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

    let accessRole: BrainAccessRole | null = null;

    if (organizationMembership?.role === "OWNER") {
      accessRole = "ORGANIZATION_OWNER";
    } else {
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

      if (brainMembership) {
        accessRole = brainMembership.role;
      }
    }

    if (!accessRole) {
      throw new BrainNotFoundError();
    }

    return {
      id: brain.id,
      organizationId: brain.organizationId,
      name: brain.name,
      status: brain.status,
      accessRole,
      archivedAt: brain.archivedAt?.toISOString() ?? null,
      createdAt: brain.createdAt.toISOString(),
      updatedAt: brain.updatedAt.toISOString(),
    };
  }
}
