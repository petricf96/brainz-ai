import { Suspense, useMemo } from "react";
import { RouterProvider } from "@tanstack/react-router";
import { createAppRouter } from "@/app/router/router";
import { AppProviders } from "@/app/providers/app-providers";
import { SessionBootstrapScreen } from "@/features/auth/components/session-status-screens";

function AppRouter() {
  const router = useMemo(() => createAppRouter(), []);

  return (
    <Suspense fallback={<SessionBootstrapScreen />}>
      <RouterProvider router={router} />
    </Suspense>
  );
}

export function App() {
  return (
    <AppProviders>
      <AppRouter />
    </AppProviders>
  );
}
