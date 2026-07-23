import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { KNOWLEDGE_PROPOSAL_REJECTED_AUDIT_ACTION } from "../../../../audit/application/audit-actions";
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
  MAX_REJECTION_REASON_LENGTH,
  normalizeRequiredBoundedString,
  parseExpectedUpdatedAt,
} from "../knowledge-proposal-review.rules";
import type { RejectKnowledgeProposalInput } from "./reject-knowledge-proposal.input";
import type { RejectKnowledgeProposalResult } from "./reject-knowledge-proposal.result";

@Injectable()
export class RejectKnowledgeProposalUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brainAccessPolicy: BrainAccessPolicy,
    private readonly auditWriter: AuditWriter,
  ) {}

  async execute(
    input: RejectKnowledgeProposalInput,
  ): Promise<RejectKnowledgeProposalResult> {
    let expectedUpdatedAt: Date;
    let reason: string;

    try {
      expectedUpdatedAt = parseExpectedUpdatedAt(input.expectedUpdatedAt);
      reason = normalizeRequiredBoundedString(
        input.reason,
        "reason",
        MAX_REJECTION_REASON_LENGTH,
      );
    } catch (error) {
      throw new InvalidKnowledgeProposalReviewInputError(
        error instanceof Error ? error.message : "Invalid reject input",
      );
    }

    await this.brainAccessPolicy.requireEditorAccess({
      brainId: input.brainId,
      actorUserId: input.actorUserId,
    });

    return this.prisma.$transaction(async (tx) => {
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
          status: "REJECTED",
          reviewedById: input.actorUserId,
          reviewedAt: new Date(),
          rejectionReason: reason,
        },
      });

      if (transitioned.count !== 1) {
        await this.mapFailedTransition(tx, input.proposalId, input.brainId);
      }

      await this.auditWriter.write(tx, {
        action: KNOWLEDGE_PROPOSAL_REJECTED_AUDIT_ACTION,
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
        },
      });

      const rejected = await tx.knowledgeProposal.findFirstOrThrow({
        where: {
          id: proposal.id,
          brainId: input.brainId,
        },
        select: {
          id: true,
          status: true,
          reviewedById: true,
          reviewedAt: true,
          rejectionReason: true,
          updatedAt: true,
        },
      });

      if (
        rejected.status !== "REJECTED" ||
        rejected.reviewedById === null ||
        rejected.reviewedAt === null ||
        rejected.rejectionReason === null
      ) {
        throw new KnowledgeProposalReviewInvariantError(
          "Rejected proposal is missing required review metadata",
        );
      }

      return {
        proposal: {
          id: rejected.id,
          status: "REJECTED",
          reviewedById: rejected.reviewedById,
          reviewedAt: rejected.reviewedAt.toISOString(),
          rejectionReason: rejected.rejectionReason,
          updatedAt: rejected.updatedAt.toISOString(),
        },
      };
    });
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
