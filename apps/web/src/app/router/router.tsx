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
import { SourcesPage } from "@/features/sources/pages/sources-page";
import { SourceDetailPage } from "@/features/sources/pages/source-detail-route";
import { validateSourcesSearch } from "@/features/sources/model/source-filters";
import { ProposalsPage } from "@/features/proposals/pages/proposals-page";
import { ProposalReviewPage } from "@/features/proposals/pages/proposal-review-route";
import { validateProposalsSearch } from "@/features/proposals/model/proposal-filters";
import { MemoriesPage } from "@/features/memories/pages/memories-page";
import { MemoryDetailPage } from "@/features/memories/pages/memory-detail-route";
import { validateMemoriesSearch } from "@/features/memories/model/memory-filters";
import { ProcessingPage } from "@/features/processing/pages/processing-page";
import { ProcessingRunDetailPage } from "@/features/processing/pages/processing-run-detail-route";
import { validateProcessingSearch } from "@/features/processing/model/processing-filters";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { WorkspaceProvider } from "@/features/workspace/session/workspace-provider";
import { isUuid } from "@/shared/lib/is-uuid";

/**
 * Route protection derives from AuthSessionProvider (React context), not a
 * duplicated router-context copy. Root gates on bootstrap; public/app layouts
 * redirect using the same canonical status. Future permission checks can wrap
 * feature routes the same way without inventing a second auth source of truth.
 *
 * Workspace org/brain selection resolves inside the authenticated shell —
 * root and post-login always prefer `/home` rather than a fixture Brain.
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

function PublicLayout() {
  const auth = useAuthSession();

  if (auth.status === "authenticated") {
    return <Navigate to="/home" replace />;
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

  return (
    <WorkspaceProvider>
      <ApplicationShell />
    </WorkspaceProvider>
  );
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
    throw redirect({ to: "/home" });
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
    // Structural guard only — access is reconciled by WorkspaceProvider + BrainRouteGate.
    if (!isUuid(params.brainId)) {
      throw redirect({ to: "/home" });
    }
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
  validateSearch: validateSourcesSearch,
  component: SourcesPage,
});

const sourceDetailRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/sources/$sourceId",
  component: SourceDetailPage,
});

const processingDetailRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/processing/$processingRunId",
  component: ProcessingRunDetailPage,
});

const processingRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/processing",
  validateSearch: validateProcessingSearch,
  component: ProcessingPage,
});

const proposalsRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/proposals",
  validateSearch: validateProposalsSearch,
  component: ProposalsPage,
});

const proposalDetailRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/proposals/$proposalId",
  component: ProposalReviewPage,
});

const memoryRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/memory",
  validateSearch: validateMemoriesSearch,
  component: MemoriesPage,
});

const memoryDetailRoute = createRoute({
  getParentRoute: () => brainRoute,
  path: "/memory/$memoryId",
  component: MemoryDetailPage,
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
      sourceDetailRoute,
      processingDetailRoute,
      processingRoute,
      proposalsRoute,
      proposalDetailRoute,
      memoryRoute,
      memoryDetailRoute,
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
