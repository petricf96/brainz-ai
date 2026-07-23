import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { ApplicationShell } from "@/app/layout/application-shell";
import { HomePage } from "@/app/routes/home-page";
import { SettingsPage } from "@/app/routes/settings-page";
import { PlaceholderPage } from "@/app/routes/placeholders/placeholder-page";
import { TokenShowcase } from "@/app/dev/token-showcase";
import { LoginPage } from "@/features/auth/routes/login-page";
import { RegisterPage } from "@/features/auth/routes/register-page";
import {
  SessionBootstrapScreen,
  SessionUnavailableScreen,
} from "@/features/auth/components/session-status-screens";
import {
  getBrainById,
  getDefaultBrainId,
} from "@/shared/config/shell-navigation";
import { isUuid } from "@/shared/lib/is-uuid";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

/**
 * Route protection derives from AuthSessionProvider (React context), not a
 * duplicated router-context copy. Root gates on bootstrap; public/app layouts
 * redirect using the same canonical status. Future permission checks can wrap
 * feature routes the same way without inventing a second auth source of truth.
 */
const rootRoute = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  const auth = useAuthSession();

  if (auth.status === "checking") {
    return <SessionBootstrapScreen />;
  }

  if (auth.status === "unavailable") {
    return <SessionUnavailableScreen />;
  }

  return <Outlet />;
}

function authenticatedEntryRedirect() {
  const brainId = getDefaultBrainId();
  if (!brainId) {
    return redirect({ to: "/home" });
  }

  return redirect({
    to: "/brains/$brainId/overview",
    params: { brainId },
  });
}

function PublicLayout() {
  const auth = useAuthSession();
  const brainId = getDefaultBrainId();

  if (auth.status === "authenticated") {
    if (!brainId) {
      return <Navigate to="/home" replace />;
    }

    return (
      <Navigate to="/brains/$brainId/overview" params={{ brainId }} replace />
    );
  }

  return <Outlet />;
}

function AuthenticatedLayout() {
  const auth = useAuthSession();

  if (auth.status === "unauthenticated") {
    return <Navigate to="/login" replace />;
  }

  if (auth.status !== "authenticated" || !auth.user) {
    return <SessionBootstrapScreen />;
  }

  return <ApplicationShell />;
}

const publicLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "public",
  component: PublicLayout,
});

const loginRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: "/login",
  component: LoginPage,
});

const registerRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: "/register",
  component: RegisterPage,
});

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  component: AuthenticatedLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/",
  beforeLoad: () => {
    throw authenticatedEntryRedirect();
  },
});

const homeRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/home",
  component: HomePage,
});

const brainRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/brains/$brainId",
  beforeLoad: ({ params }) => {
    if (getBrainById(params.brainId)) {
      return;
    }

    // Allow direct navigation to UUID brains until a detail API exists.
    if (isUuid(params.brainId)) {
      return;
    }

    const fallback = getDefaultBrainId();
    if (fallback) {
      throw redirect({
        to: "/brains/$brainId/overview",
        params: { brainId: fallback },
      });
    }

    throw redirect({ to: "/home" });
  },
  component: () => <Outlet />,
});

function brainFeaturePage(
  title: string,
  description: string,
  variant: "standard" | "wide" | "focused" = "wide",
) {
  return function BrainFeaturePlaceholder() {
    return (
      <PlaceholderPage
        title={title}
        description={description}
        variant={variant}
      />
    );
  };
}

const overviewRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/overview",
  component: brainFeaturePage(
    "Overview",
    "Brain workspace overview. Attention, activity, and next actions will live here.",
    "standard",
  ),
});

const sourcesRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/sources",
  component: brainFeaturePage(
    "Sources",
    "Knowledge sources for this Brain. Tables will use the wide page layout.",
  ),
});

const processingRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/processing",
  component: brainFeaturePage(
    "Processing",
    "Processing runs and pipeline status for submitted sources.",
  ),
});

const proposalsRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/proposals",
  component: brainFeaturePage(
    "Proposals",
    "Knowledge proposals awaiting human review — PR-like, not chat-like.",
  ),
});

const memoryRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/memory",
  component: brainFeaturePage(
    "Memory",
    "Approved memories stored in this Brain.",
  ),
});

const settingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/settings",
  component: SettingsPage,
});

const tokensRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dev/tokens",
  component: TokenShowcase,
});

const routeTree = rootRoute.addChildren([
  tokensRoute,
  publicLayoutRoute.addChildren([loginRoute, registerRoute]),
  appLayoutRoute.addChildren([
    indexRoute,
    homeRoute,
    brainRoute.addChildren([
      overviewRoute,
      sourcesRoute,
      processingRoute,
      proposalsRoute,
      memoryRoute,
    ]),
    settingsRoute,
  ]),
]);

export { routeTree };

export function createAppRouter(
  history?: ReturnType<
    typeof import("@tanstack/react-router").createMemoryHistory
  >,
) {
  return createRouter({
    routeTree,
    history,
    defaultPreload: "intent",
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
