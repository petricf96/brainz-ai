import { Button } from "@/ui/button";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export function SessionBootstrapScreen() {
  return (
    <div className="flex min-h-[var(--app-height)] items-center justify-center bg-background page-padding">
      <div className="w-full max-w-sm space-y-3 text-center">
        <p className="text-[length:var(--text-caption)] font-semibold tracking-wide text-text-muted uppercase">
          BRAINZ
        </p>
        <p className="text-text-secondary">Checking your session…</p>
      </div>
    </div>
  );
}

export function SessionUnavailableScreen() {
  const { retryBootstrap } = useAuthSession();

  return (
    <div className="flex min-h-[var(--app-height)] items-center justify-center bg-background page-padding">
      <div className="w-full max-w-md space-y-4 rounded-[var(--radius-md)] border border-border bg-surface p-[var(--card-padding)] text-center shadow-sm">
        <div className="space-y-1">
          <h1 className="text-[length:var(--text-section)] font-semibold text-text-primary">
            Cannot reach BRAINZ
          </h1>
          <p className="text-text-secondary">
            We couldn’t verify your session. Check your connection and try again.
          </p>
        </div>
        <Button type="button" onClick={() => void retryBootstrap()}>
          Retry
        </Button>
      </div>
    </div>
  );
}
