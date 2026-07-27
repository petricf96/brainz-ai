import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FormField } from "@/features/auth/components/form-field";
import { useSubmitPlainTextSource } from "@/features/sources/api/sources-mutations";
import {
  MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH,
  MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH,
} from "@/features/sources/model/source-presentation";
import { isApiError } from "@/api/errors/api-error";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";
import { Input } from "@/ui/input";

const submitSchema = z.object({
  title: z
    .string()
    .max(
      MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH,
      `Title must be at most ${MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH} characters`,
    )
    .optional(),
  content: z
    .string()
    .transform((value) => value.replace(/\r\n/g, "\n"))
    .refine((value) => value.trim().length > 0, {
      message: "Content is required",
    })
    .refine(
      (value) => value.length <= MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH,
      `Content must be at most ${MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH.toLocaleString()} characters`,
    ),
});

type SubmitFormValues = z.input<typeof submitSchema>;

type SourceSubmitDialogProps = {
  brainId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SourceSubmitDialog({
  brainId,
  open,
  onOpenChange,
}: SourceSubmitDialogProps) {
  const submit = useSubmitPlainTextSource(brainId);
  const form = useForm<SubmitFormValues>({
    resolver: zodResolver(submitSchema),
    defaultValues: {
      title: "",
      content: "",
    },
  });

  useEffect(() => {
    if (open) {
      return;
    }
    form.reset({ title: "", content: "" });
    submit.reset();
  }, [open]);

  const onSubmit = form.handleSubmit(async (values) => {
    const parsed = submitSchema.parse(values);
    const title = parsed.title?.trim() ? parsed.title.trim() : null;

    try {
      await submit.mutateAsync({
        title,
        content: parsed.content,
      });
      onOpenChange(false);
    } catch (error) {
      if (isApiError(error)) {
        if (error.code === "VALIDATION") {
          for (const [field, messages] of Object.entries(error.fieldErrors)) {
            if (field === "title" || field === "content") {
              form.setError(field, { message: messages[0] });
            }
          }
          if (Object.keys(error.fieldErrors).length > 0) {
            return;
          }
        }
        form.setError("root", {
          message: error.message || "Could not submit this Source.",
        });
        return;
      }
      form.setError("root", {
        message: "Could not submit this Source.",
      });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="source-submit-description">
        <DialogHeader>
          <DialogTitle>Add Source</DialogTitle>
          <DialogDescription id="source-submit-description">
            Submit plain text for knowledge extraction. Processing starts after
            submission.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={onSubmit} noValidate>
          <FormField
            label="Title (optional)"
            htmlFor="source-title"
            error={form.formState.errors.title?.message}
          >
            <Input
              id="source-title"
              autoComplete="off"
              disabled={submit.isPending}
              aria-invalid={Boolean(form.formState.errors.title)}
              aria-describedby={
                form.formState.errors.title ? "source-title-error" : undefined
              }
              {...form.register("title")}
            />
          </FormField>

          <FormField
            label="Content"
            htmlFor="source-content"
            error={form.formState.errors.content?.message}
          >
            <textarea
              id="source-content"
              rows={10}
              disabled={submit.isPending}
              aria-invalid={Boolean(form.formState.errors.content)}
              aria-describedby={
                form.formState.errors.content
                  ? "source-content-error"
                  : undefined
              }
              className="min-h-40 w-full rounded-[var(--radius)] border border-input bg-background px-3 py-2 text-[length:var(--text-body)] text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55"
              {...form.register("content")}
            />
          </FormField>

          {form.formState.errors.root?.message ? (
            <p role="alert" className="text-[length:var(--text-caption)] text-destructive">
              {form.formState.errors.root.message}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={submit.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submit.isPending}>
              {submit.isPending ? "Submitting…" : "Submit Source"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
