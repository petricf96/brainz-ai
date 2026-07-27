import { Link } from "@tanstack/react-router";
import { LayoutDashboard } from "lucide-react";
import { Separator } from "@/ui/separator";
import type { BrainFeatureKey } from "@/shared/types/shell-navigation";
import type { AuthenticatedUser } from "@brainz/contracts";
import { OrganizationSwitcher } from "@/app/layout/organization-switcher";
import { BrainSelector } from "@/app/layout/brain-selector";
import { PrimaryNavigation } from "@/app/layout/primary-navigation";
import { SecondaryNavigation } from "@/app/layout/secondary-navigation";
import { UserNavigation } from "@/app/layout/user-navigation";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { cn } from "@/shared/lib/utils";

type AppSidebarProps = {
  user: AuthenticatedUser;
  activeBrainId: string | null;
  activeFeature?: BrainFeatureKey;
  activeSecondary?: "settings" | "help";
  workspaceActive?: boolean;
  onNavigate?: () => void;
  className?: string;
  id?: string;
};

export function AppSidebar({
  user,
  activeBrainId,
  activeFeature,
  activeSecondary,
  workspaceActive = false,
  onNavigate,
  className,
  id,
}: AppSidebarProps) {
  const { selectedBrainId, isWorkspaceReady } = useWorkspace();
  const navigationBrainId = activeBrainId ?? selectedBrainId;

  return (
    <div
      id={id}
      className={cn(
        "flex h-full min-h-0 w-full flex-col bg-sidebar text-sidebar-foreground",
        className,
      )}
    >
      <div className="shrink-0 border-b border-sidebar-border p-3 pb-2">
        <Link
          to="/home"
          onClick={onNavigate}
          className="mb-2 inline-flex px-2 text-[length:var(--text-caption)] font-semibold tracking-wide text-sidebar-muted uppercase transition-colors hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          BRAINZ
        </Link>
        <OrganizationSwitcher />
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        <nav aria-label="Workspace">
          <Link
            to="/home"
            onClick={onNavigate}
            aria-current={workspaceActive ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center gap-2.5 rounded-[var(--radius)] px-2 text-[length:var(--text-label)] transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
              workspaceActive
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
            )}
          >
            <LayoutDashboard
              className="size-4 shrink-0 opacity-80"
              aria-hidden="true"
            />
            <span>Workspace</span>
          </Link>
        </nav>

        <BrainSelector onNavigate={onNavigate} />
        {navigationBrainId && isWorkspaceReady ? (
          <>
            <Separator className="bg-sidebar-border" />
            <PrimaryNavigation
              brainId={navigationBrainId}
              activeFeature={activeFeature}
              onNavigate={onNavigate}
            />
          </>
        ) : null}
      </div>

      <div className="shrink-0 space-y-2 border-t border-sidebar-border p-3">
        <SecondaryNavigation
          activeKey={activeSecondary}
          onNavigate={onNavigate}
        />
        <Separator className="bg-sidebar-border" />
        <UserNavigation user={user} />
      </div>
    </div>
  );
}
