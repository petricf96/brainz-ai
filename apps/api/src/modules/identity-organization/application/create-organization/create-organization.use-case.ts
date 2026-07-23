import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../infrastructure/database/prisma.service";
import { OutboxWriter } from "../../../../infrastructure/outbox/persistence/outbox.writer";
import { ORGANIZATION_CREATED_V1 } from "../../../../integration-events/identity-organization/organization-created.v1";
import { ORGANIZATION_CREATED_AUDIT_ACTION } from "../../../audit/application/audit-actions";
import { AuditWriter } from "../../../audit/application/audit-writer";
import { OwnerUserNotFoundError } from "../../identity-organization.errors";
import type { CreateOrganizationInput } from "./create-organization.input";
import type { CreateOrganizationResult } from "./create-organization.result";

@Injectable()
export class CreateOrganizationUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outboxWriter: OutboxWriter,
    private readonly auditWriter: AuditWriter,
  ) {}

  async execute(input: CreateOrganizationInput): Promise<CreateOrganizationResult> {
    const name = input.name.trim();
    const ownerUserId = input.ownerUserId;

    const owner = await this.prisma.user.findUnique({
      where: { id: ownerUserId },
    });

    if (!owner) {
      throw new OwnerUserNotFoundError();
    }

    const organization = await this.prisma.$transaction(async (tx) => {
      const createdOrganization = await tx.organization.create({
        data: {
          name,
          status: "ACTIVE",
        },
      });

      await tx.organizationMembership.create({
        data: {
          organizationId: createdOrganization.id,
          userId: ownerUserId,
          role: "OWNER",
        },
      });

      await this.auditWriter.write(tx, {
        action: ORGANIZATION_CREATED_AUDIT_ACTION,
        actor: {
          type: "USER",
          id: ownerUserId,
        },
        scope: {
          organizationId: createdOrganization.id,
        },
        resource: {
          type: "organization",
          id: createdOrganization.id,
        },
        outcome: "SUCCESS",
        metadata: {
          organizationName: createdOrganization.name,
        },
      });

      await this.outboxWriter.enqueue(tx, {
        eventName: ORGANIZATION_CREATED_V1,
        aggregateType: "organization",
        aggregateId: createdOrganization.id,
        payload: {
          organizationId: createdOrganization.id,
          ownerUserId,
          organizationName: createdOrganization.name,
        },
      });

      return createdOrganization;
    });

    return {
      id: organization.id,
      name: organization.name,
      status: "ACTIVE",
      owner: {
        userId: ownerUserId,
        role: "OWNER",
      },
      createdAt: organization.createdAt.toISOString(),
    };
  }
}
