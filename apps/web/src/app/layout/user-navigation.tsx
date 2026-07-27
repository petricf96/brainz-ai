import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { AuthenticatedUser } from "@brainz/contracts";
import { LogOut } from "lucide-react";
import { Avatar, AvatarFallback } from "@/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { userInitials } from "@/features/auth/session/auth-session.types";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { clearWorkspaceSelection } from "@/features/workspace/model/workspace-selection-storage";
import { cn } from "@/shared/lib/utils";

type UserNavigationProps = {
  user: AuthenticatedUser;
  className?: string;
};

export function UserNavigation({ user, className }: UserNavigationProps) {
  const { logout } = useAuthSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const onLogout = async () => {
    const userId = user.id;
    await logout();
    clearWorkspaceSelection(userId);
    queryClient.clear();
    await navigate({ to: "/login" });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex w-full items-center gap-3 rounded-[var(--radius)] px-2 py-2 text-left transition-colors",
            "hover:bg-sidebar-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
            className,
          )}
          aria-label={`Account menu for ${user.displayName}`}
        >
          <Avatar className="size-8 border border-sidebar-border">
            <AvatarFallback className="bg-sidebar-accent text-sidebar-accent-foreground">
              {userInitials(user)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[length:var(--text-label)] font-medium text-sidebar-foreground">
              {user.displayName}
            </p>
            <p className="truncate text-[length:var(--text-caption)] text-sidebar-muted">
              {user.email}
            </p>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-56">
        <div className="px-2 py-1.5">
          <p className="truncate text-[length:var(--text-label)] font-medium">
            {user.displayName}
          </p>
          <p className="truncate text-[length:var(--text-caption)] text-text-muted">
            {user.email}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void onLogout();
          }}
        >
          <LogOut className="size-4" aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
