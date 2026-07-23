import { Suspense } from "react";
import { render, type RenderResult } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { createAppRouter } from "@/app/router/router";
import { createAppQueryClient } from "@/app/providers/query-client";
import { AuthSessionProvider } from "@/features/auth/session/auth-session-provider";
import { SessionBootstrapScreen } from "@/features/auth/components/session-status-screens";

export function renderApp(initialPath = "/home"): RenderResult {
  const history = createMemoryHistory({
    initialEntries: [initialPath],
  });
  const router = createAppRouter(history);
  const queryClient = createAppQueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthSessionProvider>
        <Suspense fallback={<SessionBootstrapScreen />}>
          <RouterProvider router={router} />
        </Suspense>
      </AuthSessionProvider>
    </QueryClientProvider>,
  );
}
