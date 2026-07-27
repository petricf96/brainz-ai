import { ChevronDown } from "lucide-react";
import type { OrganizationListItem } from "@brainz/contracts";
import {
  organizationInitials,
  organizationRoleLabel,
} from "@/features/workspace/model/permission-helpers";
import { useWorkspace } from "@/features/workspace/session/workspace-provider";
import { Button } from "@/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { cn } from "@/shared/lib/utils";

type OrganizationSwitcherProps = {
  className?: string;
};

function SwitcherSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex w-full items-center gap-3 rounded-[var(--radius)] px-2 py-2",
        className,
      )}
      aria-busy="true"
      aria-label="Loading organizations"
    >
      <span className="size-8 shrink-0 animate-pulse rounded-[var(--radius)] bg-sidebar-accent" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="h-3 w-28 animate-pulse rounded bg-sidebar-accent" />
        <div className="h-2.5 w-16 animate-pulse rounded bg-sidebar-accent/70" />
      </div>
    </div>
  );
}

function OrganizationRow({
  organization,
  selected,
}: {
  organization: OrganizationListItem;
  selected?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius)] bg-sidebar-accent text-[length:var(--text-caption)] font-semibold text-sidebar-accent-foreground"
      >
        {organizationInitials(organization.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate text-[length:var(--text-label)]",
            selected ? "font-medium text-sidebar-foreground" : "text-sidebar-foreground",
          )}
          title={organization.name}
        >
          {organization.name}
        </p>
        <p className="truncate text-[length:var(--text-caption)] text-sidebar-muted">
          {organizationRoleLabel(organization.membershipRole)}
        </p>
      </div>
    </div>
  );
}

export function OrganizationSwitcher({ className }: OrganizationSwitcherProps) {
  const {
    state,
    organizations,
    selectedOrganization,
    selectOrganization,
    retryOrganizations,
  } = useWorkspace();

  if (state.status === "loading-organizations") {
    return <SwitcherSkeleton className={className} />;
  }

  if (state.status === "organizations-error") {
    return (
      <div className={cn("space-y-2 px-2 py-2", className)}>
        <p className="text-[length:var(--text-label)] text-sidebar-muted">
          Could not load organizations.
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8"
          onClick={retryOrganizations}
        >
          Retry
        </Button>
      </div>
    );
  }

  if (state.status === "no-organizations" || !selectedOrganization) {
    return (
      <div
        className={cn(
          "rounded-[var(--radius)] px-2 py-2 text-[length:var(--text-label)] text-sidebar-muted",
          className,
        )}
      >
        No organization available
      </div>
    );
  }

  if (organizations.length === 1) {
    return (
      <div
        className={cn(
          "flex w-full items-center gap-3 rounded-[var(--radius)] px-2 py-2",
          className,
        )}
      >
        <OrganizationRow organization={selectedOrganization} selected />
        <span className="sr-only">
          Current organization: {selectedOrganization.name}.
        </span>
      </div>
    );
  }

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
          aria-label={`Organization: ${selectedOrganization.name}. Change organization.`}
        >
          <OrganizationRow organization={selectedOrganization} selected />
          <ChevronDown
            className="size-4 shrink-0 text-sidebar-muted"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {organizations.map((organization) => (
          <DropdownMenuItem
            key={organization.id}
            onSelect={() => {
              selectOrganization(organization.id);
            }}
            aria-current={
              organization.id === selectedOrganization.id ? "true" : undefined
            }
          >
            <OrganizationRow
              organization={organization}
              selected={organization.id === selectedOrganization.id}
            />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
