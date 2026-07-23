import { useState } from "react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { AppSidebar } from "@/app/layout/app-sidebar";
import { MobileNavigation } from "@/app/layout/mobile-navigation";
import { TopBar } from "@/app/layout/top-bar";
import {
  BRAIN_FEATURE_NAV,
  getBrainById,
  getDefaultBrainId,
} from "@/shared/config/shell-navigation";
import type { BrainFeatureKey } from "@/shared/types/shell-navigation";
import { getWorkspaceCatalog } from "@/shared/workspace/workspace-catalog";
import { TooltipProvider } from "@/ui/tooltip";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

const FEATURE_KEYS = new Set(BRAIN_FEATURE_NAV.map((item) => item.key));

function isBrainFeatureKey(value: string): value is BrainFeatureKey {
  return FEATURE_KEYS.has(value as BrainFeatureKey);
}

/**
 * Application shell: desktop sidebar + mobile drawer + top bar + outlet.
 *
 * Scroll model: one primary scroll region on <main>. Sidebar and top bar are
 * sticky/fixed-height peers; the main column scrolls independently.
 */
export function ApplicationShell() {
  const { user } = useAuthSession();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const context = resolveShellContext(pathname);

  if (!user) {
    return null;
  }

  return (
    <TooltipProvider>
      <div className="flex h-[var(--app-height)] min-h-0 bg-background text-text-primary">
        <aside
          className="hidden w-64 shrink-0 border-r border-sidebar-border lg:flex"
          aria-label="Workspace"
        >
          <AppSidebar
            user={user}
            activeBrainId={context.activeBrainId}
            activeFeature={context.activeFeature}
            activeSecondary={context.activeSecondary}
            workspaceActive={context.workspaceActive}
          />
        </aside>

        <MobileNavigation
          open={mobileNavOpen}
          onOpenChange={setMobileNavOpen}
          user={user}
          activeBrainId={context.activeBrainId}
          activeFeature={context.activeFeature}
          activeSecondary={context.activeSecondary}
          workspaceActive={context.workspaceActive}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            title={context.title}
            breadcrumb={context.breadcrumb}
            onOpenMobileNav={() => setMobileNavOpen(true)}
          />
          <main className="min-h-0 flex-1 overflow-y-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

type ShellContext = {
  activeBrainId: string | null;
  activeFeature?: BrainFeatureKey;
  activeSecondary?: "settings" | "help";
  workspaceActive?: boolean;
  title: string;
  breadcrumb: string[];
};

function resolveShellContext(pathname: string): ShellContext {
  const catalog = getWorkspaceCatalog();
  const orgName = catalog.organization?.name ?? "Workspace";
  const defaultBrainId = getDefaultBrainId();

  if (pathname === "/home" || pathname === "/") {
    return {
      activeBrainId: defaultBrainId,
      workspaceActive: true,
      title: "Workspace",
      breadcrumb: [orgName, "Workspace"],
    };
  }

  if (pathname.startsWith("/settings")) {
    return {
      activeBrainId: defaultBrainId,
      activeSecondary: "settings",
      title: "Settings",
      breadcrumb: [orgName, "Settings"],
    };
  }

  const brainMatch = pathname.match(/^\/brains\/([^/]+)(?:\/([^/]+))?/);

  if (brainMatch) {
    const brainId = brainMatch[1];
    const featureSegment = brainMatch[2] ?? "overview";
    const brain = getBrainById(brainId);
    const feature = isBrainFeatureKey(featureSegment)
      ? featureSegment
      : "overview";
    const featureLabel =
      BRAIN_FEATURE_NAV.find((item) => item.key === feature)?.label ??
      "Overview";

    return {
      activeBrainId: brain?.id ?? brainId,
      activeFeature: feature,
      title: featureLabel,
      breadcrumb: [orgName, brain?.name ?? "Brain", featureLabel],
    };
  }

  return {
    activeBrainId: defaultBrainId,
    title: "BRAINZ",
    breadcrumb: [orgName],
  };
}
