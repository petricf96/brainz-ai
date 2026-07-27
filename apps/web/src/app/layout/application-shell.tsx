import { useState } from "react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { AppSidebar } from "@/app/layout/app-sidebar";
import { MobileNavigation } from "@/app/layout/mobile-navigation";
import { TopBar } from "@/app/layout/top-bar";
import { BRAIN_FEATURE_NAV } from "@/shared/config/shell-navigation";
import type { BrainFeatureKey } from "@/shared/types/shell-navigation";
import { TooltipProvider } from "@/ui/tooltip";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { BrainRouteGate } from "@/features/workspace/components/brain-route-gate";
import { isBrainFeatureKey } from "@/features/workspace/model/brain-route";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";

/**
 * Application shell: desktop sidebar + mobile drawer + top bar + outlet.
 *
 * Scroll model: one primary scroll region on <main>. Sidebar and top bar are
 * sticky/fixed-height peers; the main column scrolls independently.
 */
export function ApplicationShell() {
  const { user } = useAuthSession();
  const workspace = useWorkspace();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const context = resolveShellContext(pathname, workspace);

  if (!user) {
    return null;
  }

  const outlet =
    context.isBrainRoute ? (
      <BrainRouteGate status={workspace.routeBrainStatus}>
        <Outlet />
      </BrainRouteGate>
    ) : (
      <Outlet />
    );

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
          <main className="min-h-0 flex-1 overflow-y-auto">{outlet}</main>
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
  isBrainRoute: boolean;
};

function resolveShellContext(
  pathname: string,
  workspace: ReturnType<typeof useWorkspace>,
): ShellContext {
  const orgName =
    workspace.selectedOrganization?.name ??
    (workspace.state.status === "loading-organizations"
      ? "Workspace"
      : "Workspace");
  const defaultBrainId = workspace.selectedBrainId;

  if (pathname === "/home" || pathname === "/") {
    return {
      activeBrainId: defaultBrainId,
      workspaceActive: true,
      title: "Workspace",
      breadcrumb: [orgName, "Workspace"],
      isBrainRoute: false,
    };
  }

  if (pathname.startsWith("/settings")) {
    return {
      activeBrainId: defaultBrainId,
      activeSecondary: "settings",
      title: "Settings",
      breadcrumb: [orgName, "Settings"],
      isBrainRoute: false,
    };
  }

  const brainMatch = pathname.match(/^\/brains\/([^/]+)(?:\/([^/]+))?/);

  if (brainMatch) {
    const brainId = brainMatch[1]!;
    const featureSegment = brainMatch[2] ?? "overview";
    const isProcessingDetail = featureSegment === "processing" && Boolean(
      pathname.match(/^\/brains\/[^/]+\/processing\/[^/]+/),
    );
    const isSourceDetail = featureSegment === "sources" && Boolean(
      pathname.match(/^\/brains\/[^/]+\/sources\/[^/]+/),
    );
    const isProposalDetail = featureSegment === "proposals" && Boolean(
      pathname.match(/^\/brains\/[^/]+\/proposals\/[^/]+/),
    );
    const isMemoryDetail = featureSegment === "memory" && Boolean(
      pathname.match(/^\/brains\/[^/]+\/memory\/[^/]+/),
    );
    const brain =
      workspace.brains.find((item) => item.id === brainId) ??
      (workspace.selectedBrain?.id === brainId
        ? workspace.selectedBrain
        : null);
    const feature = isBrainFeatureKey(featureSegment)
      ? featureSegment
      : "overview";
    const featureLabel =
      BRAIN_FEATURE_NAV.find((item) => item.key === feature)?.label ??
      "Overview";

    const brainName =
      brain?.name ??
      (workspace.routeBrainStatus.status === "archived"
        ? workspace.routeBrainStatus.name
        : "Brain");

    return {
      activeBrainId: brainId,
      activeFeature: feature,
      title: isSourceDetail
        ? "Source"
        : isProcessingDetail
          ? "Processing run"
          : isProposalDetail
          ? "Proposal review"
          : isMemoryDetail
            ? "Memory detail"
            : featureLabel,
      breadcrumb: isSourceDetail
        ? [orgName, brainName, "Sources", "Detail"]
        : isProcessingDetail
          ? [orgName, brainName, "Processing", "Run"]
          : isProposalDetail
          ? [orgName, brainName, "Proposals", "Review"]
          : isMemoryDetail
            ? [orgName, brainName, "Memory", "Detail"]
            : [orgName, brainName, featureLabel],
      isBrainRoute: true,
    };
  }

  return {
    activeBrainId: defaultBrainId,
    title: "BRAINZ",
    breadcrumb: [orgName],
    isBrainRoute: false,
  };
}
