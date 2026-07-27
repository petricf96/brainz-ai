import { Injectable } from "@nestjs/common";
import type {
  BrainAccessRole,
  ListOrganizationBrainsResponse,
} from "@brainz/contracts";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { OrganizationNotFoundError } from "../../brain-management.errors";
import type { ListAccessibleBrainsInput } from "./list-accessible-brains.input";

/**
 * Navigation list for an Organization.
 *
 * Query strategy (bounded, no per-Brain membership loops):
 * 1. Resolve actor OrganizationMembership for the route organizationId.
 * 2. Missing membership → OrganizationNotFoundError (mapped to 404; no existence leak).
 * 3. OWNER → one findMany of ACTIVE brains in the org (accessRole = ORGANIZATION_OWNER).
 * 4. Otherwise → one findMany of ACTIVE brains in the org that have a BrainMembership
 *    for the actor, with role selected in the same query.
 */
@Injectable()
export class ListAccessibleBrainsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    input: ListAccessibleBrainsInput,
  ): Promise<ListOrganizationBrainsResponse> {
    const organizationMembership =
      await this.prisma.organizationMembership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: input.organizationId,
            userId: input.actorUserId,
          },
        },
        select: {
          role: true,
        },
      });

    if (!organizationMembership) {
      throw new OrganizationNotFoundError();
    }

    if (organizationMembership.role === "OWNER") {
      const brains = await this.prisma.brain.findMany({
        where: {
          organizationId: input.organizationId,
          status: "ACTIVE",
        },
        select: {
          id: true,
          organizationId: true,
          name: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });

      return {
        items: brains.map((brain) => ({
          id: brain.id,
          organizationId: brain.organizationId,
          name: brain.name,
          status: brain.status,
          accessRole: "ORGANIZATION_OWNER" satisfies BrainAccessRole,
          createdAt: brain.createdAt.toISOString(),
          updatedAt: brain.updatedAt.toISOString(),
        })),
      };
    }

    const brains = await this.prisma.brain.findMany({
      where: {
        organizationId: input.organizationId,
        status: "ACTIVE",
        memberships: {
          some: {
            userId: input.actorUserId,
          },
        },
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        memberships: {
          where: {
            userId: input.actorUserId,
          },
          select: {
            role: true,
          },
          take: 1,
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });

    return {
      items: brains.flatMap((brain) => {
        const role = brain.memberships[0]?.role;
        if (!role) {
          return [];
        }

        return [
          {
            id: brain.id,
            organizationId: brain.organizationId,
            name: brain.name,
            status: brain.status,
            accessRole: role,
            createdAt: brain.createdAt.toISOString(),
            updatedAt: brain.updatedAt.toISOString(),
          },
        ];
      }),
    };
  }
}
