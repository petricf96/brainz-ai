import { Link } from "@tanstack/react-router";
import { AuthPageLayout } from "@/features/auth/components/auth-page-layout";
import { RegisterForm } from "@/features/auth/components/register-form";

export function RegisterPage() {
  return (
    <AuthPageLayout
      title="Create account"
      description="Start with a personal account. Organizations come next."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-medium text-text-primary underline-offset-2 hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthPageLayout>
  );
}
