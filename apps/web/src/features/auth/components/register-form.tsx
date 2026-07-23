import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { FormField } from "@/features/auth/components/form-field";
import { PasswordInput } from "@/features/auth/components/password-input";
import {
  registerSchema,
  type RegisterFormValues,
} from "@/features/auth/schemas/auth-forms";
import {
  getAuthErrorMessage,
  useAuthSession,
} from "@/features/auth/session/auth-session-provider";
import { isApiError } from "@/api/errors/api-error";
import { getDefaultBrainId } from "@/shared/config/shell-navigation";

export function RegisterForm() {
  const { register: registerUser } = useAuthSession();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);

    try {
      await registerUser(values);
      const brainId = getDefaultBrainId();
      if (brainId) {
        await navigate({
          to: "/brains/$brainId/overview",
          params: { brainId },
        });
      } else {
        await navigate({ to: "/home" });
      }
    } catch (error) {
      if (isApiError(error)) {
        for (const [field, messages] of Object.entries(error.fieldErrors)) {
          if (
            field === "email" ||
            field === "password" ||
            field === "displayName"
          ) {
            form.setError(field, { message: messages[0] });
          }
        }

        if (Object.keys(error.fieldErrors).length > 0) {
          return;
        }
      }

      setFormError(
        getAuthErrorMessage(
          error,
          "Something went wrong while creating your account. Try again.",
        ),
      );
    }
  });

  const submitting = form.formState.isSubmitting;

  return (
    <form className="grid gap-4" onSubmit={onSubmit} noValidate>
      <FormField
        label="Display name"
        htmlFor="register-display-name"
        error={form.formState.errors.displayName?.message}
      >
        <Input
          id="register-display-name"
          type="text"
          autoComplete="name"
          aria-invalid={Boolean(form.formState.errors.displayName)}
          disabled={submitting}
          {...form.register("displayName")}
        />
      </FormField>

      <FormField
        label="Email"
        htmlFor="register-email"
        error={form.formState.errors.email?.message}
      >
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          aria-invalid={Boolean(form.formState.errors.email)}
          disabled={submitting}
          {...form.register("email")}
        />
      </FormField>

      <FormField
        label="Password"
        htmlFor="register-password"
        error={form.formState.errors.password?.message}
      >
        <PasswordInput
          id="register-password"
          autoComplete="new-password"
          aria-invalid={Boolean(form.formState.errors.password)}
          disabled={submitting}
          {...form.register("password")}
        />
      </FormField>

      <p className="text-[length:var(--text-caption)] text-text-muted">
        Use at least 10 characters. Registration creates your account and signs
        you in.
      </p>

      {formError ? (
        <p role="alert" className="text-[length:var(--text-label)] text-destructive">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
