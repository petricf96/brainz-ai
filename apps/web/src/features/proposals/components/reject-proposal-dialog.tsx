import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FormField } from "@/features/auth/components/form-field";
import { MAX_REJECTION_REASON_LENGTH } from "@/features/proposals/model/proposal-presentation";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";

const rejectSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, { message: "A rejection reason is required" })
    .max(MAX_REJECTION_REASON_LENGTH, {
      message: `Reason must be at most ${MAX_REJECTION_REASON_LENGTH.toLocaleString()} characters`,
    }),
});

type RejectFormValues = z.infer<typeof rejectSchema>;

type RejectProposalDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  errorMessage: string | null;
  onSubmit: (reason: string) => Promise<void>;
};

export function RejectProposalDialog({
  open,
  onOpenChange,
  pending,
  errorMessage,
  onSubmit,
}: RejectProposalDialogProps) {
  const form = useForm<RejectFormValues>({
    resolver: zodResolver(rejectSchema),
    defaultValues: { reason: "" },
  });

  useEffect(() => {
    if (open) {
      return;
    }
    form.reset({ reason: "" });
  }, [open]);

  const handleSubmit = form.handleSubmit(async (values) => {
    await onSubmit(values.reason);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="reject-proposal-description">
        <DialogHeader>
          <DialogTitle>Reject proposal</DialogTitle>
          <DialogDescription id="reject-proposal-description">
            Rejected proposals do not become trusted Brain memory. Provide a
            clear reason for the decision.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={(event) => void handleSubmit(event)}>
          <FormField
            label="Rejection reason"
            htmlFor="reject-reason"
            error={form.formState.errors.reason?.message}
          >
            <textarea
              id="reject-reason"
              rows={5}
              className="min-h-28 w-full rounded-[var(--radius)] border border-input bg-background px-3 py-2 text-[length:var(--text-label)] text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              disabled={pending}
              aria-invalid={Boolean(form.formState.errors.reason)}
              aria-describedby={
                form.formState.errors.reason ? "reject-reason-error" : undefined
              }
              {...form.register("reason")}
            />
          </FormField>

          {errorMessage ? (
            <p role="alert" className="text-[length:var(--text-label)] text-destructive">
              {errorMessage}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Rejecting…" : "Reject proposal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
