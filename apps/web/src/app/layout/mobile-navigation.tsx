import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/ui/sheet";
import { AppSidebar } from "@/app/layout/app-sidebar";
import type { BrainFeatureKey } from "@/shared/types/shell-navigation";
import type { AuthenticatedUser } from "@brainz/contracts";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";

type MobileNavigationProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AuthenticatedUser;
  activeBrainId: string | null;
  activeFeature?: BrainFeatureKey;
  activeSecondary?: "settings" | "help";
  workspaceActive?: boolean;
};

/**
 * Accessible mobile navigation drawer (Radix Dialog/Sheet).
 * Intentionally a full navigation surface — not a squeezed desktop sidebar.
 */
export function MobileNavigation({
  open,
  onOpenChange,
  user,
  activeBrainId,
  activeFeature,
  activeSecondary,
  workspaceActive,
}: MobileNavigationProps) {
  const { selectedOrganization } = useWorkspace();
  const orgName = selectedOrganization?.name ?? "your workspace";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-[min(20rem,100%)] p-0 lg:hidden">
        <SheetHeader className="sr-only">
          <SheetTitle>Navigation</SheetTitle>
          <SheetDescription>
            Organization, brains, and feature navigation for {orgName}.
          </SheetDescription>
        </SheetHeader>
        <AppSidebar
          user={user}
          activeBrainId={activeBrainId}
          activeFeature={activeFeature}
          activeSecondary={activeSecondary}
          workspaceActive={workspaceActive}
          onNavigate={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}
