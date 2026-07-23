import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  KNOWLEDGE_PROPOSAL_APPROVED_AUDIT_ACTION,
  MEMORY_CREATED_AUDIT_ACTION,
} from "../../../../audit/application/audit-actions";
import { AuditWriter } from "../../../../audit/application/audit-writer";
import { BrainAccessPolicy } from "../../../../brain-management/application/access/brain-access-policy";
import { PrismaService } from "../../../../../infrastructure/database/prisma.service";
import {
  InvalidKnowledgeProposalReviewInputError,
  KnowledgeProposalNotFoundError,
  KnowledgeProposalReviewConflictError,
  KnowledgeProposalReviewInvariantError,
} from "../../../knowledge.errors";
import {
  MAX_APPROVE_CONTENT_LENGTH,
  MAX_APPROVE_TITLE_LENGTH,
  normalizeRequiredBoundedString,
  parseExpectedUpdatedAt,
} from "../knowledge-proposal-review.rules";
import { mapProposalTypeToMemoryType } from "../proposal-to-memory-type.mapper";
import type { ApproveKnowledgeProposalInput } from "./approve-knowledge-proposal.input";
import type { ApproveKnowledgeProposalResult } from "./approve-knowledge-proposal.result";

@Injectable()
export class ApproveKnowledgeProposalUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
    private readonly auditWriter: AuditWriter,
  ) {}

  async execute(
    input: ApproveKnowledgeProposalInput,
  ): Promise<ApproveKnowledgeProposalResult> {
    let expectedUpdatedAt: Date;
    let titleOverride: string | undefined;
    let contentOverride: string | undefined;

    try {
      expectedUpdatedAt = parseExpectedUpdatedAt(input.expectedUpdatedAt);

      if (input.title !== undefined) {
        titleOverride = normalizeRequiredBoundedString(
          input.title,
          "title",
          MAX_APPROVE_TITLE_LENGTH,
        );
      }

      if (input.content !== undefined) {
        contentOverride = normalizeRequiredBoundedString(
          input.content,
          "content",
          MAX_APPROVE_CONTENT_LENGTH,
        );
      }
    } catch (error) {
      throw new InvalidKnowledgeProposalReviewInputError(
        error instanceof Error ? error.message : "Invalid approve input",
      );
    }

    await this.brainAccessPolicy.requireEditorAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const proposal = await tx.knowledgeProposal.findFirst({
          where: {
            id: input.proposalId,
            brainId: input.brainId,
          },
          select: {
            id: true,
            organizationId: true,
            brainId: true,
            sourceId: true,
            processingRunId: true,
            type: true,
            status: true,
            title: true,
            content: true,
            updatedAt: true,
          },
        });

        if (!proposal) {
          throw new KnowledgeProposalNotFoundError();
        }

        const transitioned = await tx.knowledgeProposal.updateMany({
          where: {
            id: proposal.id,
            brainId: input.brainId,
            status: "PENDING_REVIEW",
            updatedAt: expectedUpdatedAt,
          },
          data: {
            status: "APPROVED",
            reviewedById: input.actorUserId,
            reviewedAt: new Date(),
            rejectionReason: null,
          },
        });

        if (transitioned.count !== 1) {
          await this.mapFailedTransition(tx, input.proposalId, input.brainId);
        }

        const memoryTitle = titleOverride ?? proposal.title;
        const memoryContent = contentOverride ?? proposal.content;
        const memoryType = mapProposalTypeToMemoryType(proposal.type);

        const memory = await tx.memory.create({
          data: {
            organizationId: proposal.organizationId,
            brainId: proposal.brainId,
            sourceId: proposal.sourceId,
            knowledgeProposalId: proposal.id,
            type: memoryType,
            status: "ACTIVE",
            title: memoryTitle,
            content: memoryContent,
            createdById: input.actorUserId,
          },
        });

        await this.auditWriter.write(tx, {
          action: KNOWLEDGE_PROPOSAL_APPROVED_AUDIT_ACTION,
          actor: {
            type: "USER",
            id: input.actorUserId,
          },
          scope: {
            organizationId: proposal.organizationId,
            brainId: proposal.brainId,
          },
          resource: {
            type: "knowledge-proposal",
            id: proposal.id,
          },
          outcome: "SUCCESS",
          metadata: {
            sourceId: proposal.sourceId,
            processingRunId: proposal.processingRunId,
            memoryId: memory.id,
            usedTitleOverride: titleOverride !== undefined,
            usedContentOverride: contentOverride !== undefined,
          },
        });

        await this.auditWriter.write(tx, {
          action: MEMORY_CREATED_AUDIT_ACTION,
          actor: {
            type: "USER",
            id: input.actorUserId,
          },
          scope: {
            organizationId: proposal.organizationId,
            brainId: proposal.brainId,
          },
          resource: {
            type: "memory",
            id: memory.id,
          },
          outcome: "SUCCESS",
          metadata: {
            sourceId: proposal.sourceId,
            knowledgeProposalId: proposal.id,
            memoryType,
          },
        });

        const approved = await tx.knowledgeProposal.findFirstOrThrow({
          where: {
            id: proposal.id,
            brainId: input.brainId,
          },
          select: {
            id: true,
            status: true,
            reviewedById: true,
            reviewedAt: true,
            updatedAt: true,
          },
        });

        if (
          approved.status !== "APPROVED" ||
          approved.reviewedById === null ||
          approved.reviewedAt === null
        ) {
          throw new KnowledgeProposalReviewInvariantError(
            "Approved proposal is missing required review metadata",
          );
        }

        return {
          proposal: {
            id: approved.id,
            status: "APPROVED",
            reviewedById: approved.reviewedById,
            reviewedAt: approved.reviewedAt.toISOString(),
            updatedAt: approved.updatedAt.toISOString(),
          },
          memory: {
            id: memory.id,
            organizationId: memory.organizationId,
            brainId: memory.brainId,
            sourceId: memory.sourceId,
            knowledgeProposalId: memory.knowledgeProposalId,
            type: memory.type,
            status: memory.status,
            title: memory.title,
            content: memory.content,
            createdById: memory.createdById,
            createdAt: memory.createdAt.toISOString(),
            updatedAt: memory.updatedAt.toISOString(),
          },
        };
      });
    } catch (error) {
      if (
        error instanceof KnowledgeProposalNotFoundError ||
        error instanceof KnowledgeProposalReviewConflictError ||
        error instanceof KnowledgeProposalReviewInvariantError ||
        error instanceof InvalidKnowledgeProposalReviewInputError
      ) {
        throw error;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new KnowledgeProposalReviewInvariantError(
          "Memory uniqueness invariant violated for knowledge proposal",
        );
      }

      throw error;
    }
  }

  private async mapFailedTransition(
    tx: Prisma.TransactionClient,
    proposalId: string,
    brainId: string,
  ): Promise<never> {
    const current = await tx.knowledgeProposal.findFirst({
      where: {
        id: proposalId,
        brainId,
      },
      select: {
        status: true,
        updatedAt: true,
      },
    });

    if (!current) {
      throw new KnowledgeProposalNotFoundError();
    }

    if (current.status === "APPROVED" || current.status === "REJECTED") {
      throw new KnowledgeProposalReviewConflictError(
        "Knowledge proposal has already been reviewed",
      );
    }

    if (current.status === "PENDING_REVIEW") {
      throw new KnowledgeProposalReviewConflictError(
        "Knowledge proposal was modified concurrently",
      );
    }

    throw new KnowledgeProposalReviewInvariantError(
      `Unexpected knowledge proposal status: ${current.status}`,
    );
  }
}
