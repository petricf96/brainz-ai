import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { FormField } from "@/features/auth/components/form-field";
import { PasswordInput } from "@/features/auth/components/password-input";
import {
  loginSchema,
  type LoginFormValues,
} from "@/features/auth/schemas/auth-forms";
import {
  getAuthErrorMessage,
  useAuthSession,
} from "@/features/auth/session/auth-session-provider";
import { isApiError } from "@/api/errors/api-error";
import { getDefaultBrainId } from "@/shared/config/shell-navigation";

export function LoginForm() {
  const { login } = useAuthSession();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);

    try {
      await login(values);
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
          if (field === "email" || field === "password") {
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
          "Something went wrong while signing you in. Try again.",
        ),
      );
    }
  });

  const submitting = form.formState.isSubmitting;

  return (
    <form className="grid gap-4" onSubmit={onSubmit} noValidate>
      <FormField
        label="Email"
        htmlFor="login-email"
        error={form.formState.errors.email?.message}
      >
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          aria-invalid={Boolean(form.formState.errors.email)}
          aria-describedby={
            form.formState.errors.email ? "login-email-error" : undefined
          }
          disabled={submitting}
          {...form.register("email")}
        />
      </FormField>

      <FormField
        label="Password"
        htmlFor="login-password"
        error={form.formState.errors.password?.message}
      >
        <PasswordInput
          id="login-password"
          autoComplete="current-password"
          aria-invalid={Boolean(form.formState.errors.password)}
          aria-describedby={
            form.formState.errors.password ? "login-password-error" : undefined
          }
          disabled={submitting}
          {...form.register("password")}
        />
      </FormField>

      {formError ? (
        <p role="alert" className="text-[length:var(--text-label)] text-destructive">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
