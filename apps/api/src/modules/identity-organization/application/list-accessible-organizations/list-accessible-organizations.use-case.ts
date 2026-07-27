import { Injectable } from "@nestjs/common";
import type { ListOrganizationsResponse } from "@brainz/contracts";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import type { ListAccessibleOrganizationsInput } from "./list-accessible-organizations.input";

@Injectable()
export class ListAccessibleOrganizationsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    input: ListAccessibleOrganizationsInput,
  ): Promise<ListOrganizationsResponse> {
    // Single query: memberships for actor + organization fields. No N+1.
    const memberships = await this.prisma.organizationMembership.findMany({
      where: {
        userId: input.actorUserId,
      },
      select: {
        role: true,
        organization: {
          select: {
            id: true,
            name: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: [
        { organization: { name: "asc" } },
        { organization: { id: "asc" } },
      ],
    });

    return {
      items: memberships.map((membership) => ({
        id: membership.organization.id,
        name: membership.organization.name,
        status: membership.organization.status,
        membershipRole: membership.role,
        createdAt: membership.organization.createdAt.toISOString(),
        updatedAt: membership.organization.updatedAt.toISOString(),
      })),
    };
  }
}
