import { useState } from "react";
import type { BrainProcessingRunDetail } from "@brainz/contracts";
import { isApiError } from "@/api/errors/api-error";
import { useRetryProcessingRunFromDetail } from "@/features/processing/api/processing-mutations";
import { processingErrorLabel } from "@/features/processing/model/processing-presentation";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";

type ProcessingRunRetryDialogProps = {
  brainId: string;
  run: BrainProcessingRunDetail;
};

export function ProcessingRunRetryDialog({
  brainId,
  run,
}: ProcessingRunRetryDialogProps) {
  const [open, setOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const retry = useRetryProcessingRunFromDetail(
    brainId,
    run.source.id,
    run.id,
  );

  if (!run.retryEligibility.allowed) {
    return run.retryEligibility.reason ? (
      <p className="text-[length:var(--text-caption)] text-text-muted">
        {run.retryEligibility.reason}
      </p>
    ) : null;
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Retry processing
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Retry processing?</DialogTitle>
            <DialogDescription>
              This creates a new processing attempt for the same Source. The
              previous run remains in history.
            </DialogDescription>
          </DialogHeader>
          {errorMessage ? (
            <p role="alert" className="text-[length:var(--text-label)] text-destructive">
              {errorMessage}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={retry.isPending}
              onClick={() => {
                setErrorMessage(null);
                retry.mutate(undefined, {
                  onError: (error) => {
                    if (isApiError(error)) {
                      setErrorMessage(
                        processingErrorLabel(error.backendCode, error.message),
                      );
                      return;
                    }
                    setErrorMessage("Could not retry processing.");
                  },
                });
              }}
            >
              {retry.isPending ? "Retrying…" : "Retry processing"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
