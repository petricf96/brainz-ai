import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import {
  InsufficientOrganizationRoleError,
  OrganizationArchivedError,
  OrganizationMembershipRequiredError,
  OrganizationNotFoundError,
} from "../../brain-management.errors";
import type { CreateBrainInput } from "./create-brain.input";
import type { CreateBrainResult } from "./create-brain.result";

const BRAIN_CREATE_ROLES = new Set(["OWNER", "ADMIN"]);

@Injectable()
export class CreateBrainUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: CreateBrainInput): Promise<CreateBrainResult> {
    const name = input.name.trim();
    const { organizationId, actorUserId } = input;

    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new OrganizationNotFoundError();
    }

    if (organization.status === "ARCHIVED") {
      throw new OrganizationArchivedError();
    }

    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId: actorUserId,
        },
      },
    });

    if (!membership) {
      throw new OrganizationMembershipRequiredError();
    }

    if (!BRAIN_CREATE_ROLES.has(membership.role)) {
      throw new InsufficientOrganizationRoleError();
    }

    const brain = await this.prisma.$transaction(async (tx) => {
      const createdBrain = await tx.brain.create({
        data: {
          organizationId,
          name,
          status: "ACTIVE",
        },
      });

      await tx.brainMembership.create({
        data: {
          brainId: createdBrain.id,
          userId: actorUserId,
          role: "ADMIN",
        },
      });

      return createdBrain;
    });

    return {
      id: brain.id,
      organizationId: brain.organizationId,
      name: brain.name,
      status: "ACTIVE",
      membership: {
        userId: actorUserId,
        role: "ADMIN",
      },
      createdAt: brain.createdAt.toISOString(),
    };
  }
}
