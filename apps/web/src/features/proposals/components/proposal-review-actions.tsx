import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { KnowledgeProposalDetail } from "@brainz/contracts";
import {
  useApproveKnowledgeProposal,
  useRejectKnowledgeProposal,
} from "@/features/proposals/api/proposals-mutations";
import { proposalsQueryKeys } from "@/features/proposals/api/proposals-query-keys";
import { RejectProposalDialog } from "@/features/proposals/components/reject-proposal-dialog";
import { mapProposalMutationError } from "@/features/proposals/model/proposal-errors";
import { sourcesQueryKeys } from "@/features/sources/api/sources-query-keys";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";

type ProposalReviewActionsProps = {
  brainId: string;
  proposal: KnowledgeProposalDetail;
  onConcurrencyConflict: (message: string) => void;
  onApproved?: (memoryId: string) => void;
};

export function ProposalReviewActions({
  brainId,
  proposal,
  onConcurrencyConflict,
  onApproved,
}: ProposalReviewActionsProps) {
  const queryClient = useQueryClient();
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rejectError, setRejectError] = useState<string | null>(null);

  const approve = useApproveKnowledgeProposal(
    brainId,
    proposal.id,
    proposal.source.id,
  );
  const reject = useRejectKnowledgeProposal(
    brainId,
    proposal.id,
    proposal.source.id,
  );

  const busy = approve.isPending || reject.isPending;

  const refreshAfterConflict = async (message: string) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: proposalsQueryKeys.detail(brainId, proposal.id),
      }),
      queryClient.invalidateQueries({
        queryKey: [...proposalsQueryKeys.lists(), brainId],
      }),
      queryClient.invalidateQueries({
        queryKey: sourcesQueryKeys.detail(brainId, proposal.source.id),
      }),
    ]);
    onConcurrencyConflict(message);
  };

  const handleApprove = async () => {
    setActionError(null);
    try {
      const result = await approve.mutateAsync(proposal.updatedAt);
      setApproveOpen(false);
      onApproved?.(result.memory.id);
    } catch (error) {
      const mapped = mapProposalMutationError(error);
      if (mapped.isConcurrencyConflict) {
        setApproveOpen(false);
        await refreshAfterConflict(mapped.message);
        return;
      }
      setActionError(mapped.message);
    }
  };

  const handleReject = async (reason: string) => {
    setRejectError(null);
    try {
      await reject.mutateAsync({
        expectedUpdatedAt: proposal.updatedAt,
        reason,
      });
      setRejectOpen(false);
    } catch (error) {
      const mapped = mapProposalMutationError(error);
      if (mapped.isConcurrencyConflict) {
        setRejectOpen(false);
        await refreshAfterConflict(mapped.message);
        return;
      }
      setRejectError(mapped.message);
    }
  };

  return (
    <section
      aria-labelledby="proposal-decision-heading"
      className="rounded-[var(--radius-md)] border border-border bg-surface p-4"
    >
      <h2
        id="proposal-decision-heading"
        className="text-[length:var(--text-label)] font-medium text-text-primary"
      >
        Review decision
      </h2>
      <p className="mt-1 text-[length:var(--text-label)] text-text-secondary">
        AI proposed this knowledge. Your decision determines whether it becomes
        trusted Brain memory.
      </p>

      {actionError ? (
        <p
          role="alert"
          className="mt-3 text-[length:var(--text-label)] text-destructive"
        >
          {actionError}
        </p>
      ) : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            setActionError(null);
            setApproveOpen(true);
          }}
        >
          Approve
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setActionError(null);
            setRejectError(null);
            setRejectOpen(true);
          }}
        >
          Reject
        </Button>
      </div>

      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
        <DialogContent aria-describedby="approve-proposal-description">
          <DialogHeader>
            <DialogTitle>Approve proposal</DialogTitle>
            <DialogDescription id="approve-proposal-description">
              Approving creates trusted Brain memory from this proposed content.
              This decision is final under the current review workflow.
            </DialogDescription>
          </DialogHeader>
          {actionError && approveOpen ? (
            <p role="alert" className="text-[length:var(--text-label)] text-destructive">
              {actionError}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={approve.isPending}
              onClick={() => setApproveOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={approve.isPending}
              onClick={() => void handleApprove()}
            >
              {approve.isPending ? "Approving…" : "Approve and create memory"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RejectProposalDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        pending={reject.isPending}
        errorMessage={rejectError}
        onSubmit={handleReject}
      />
    </section>
  );
}
