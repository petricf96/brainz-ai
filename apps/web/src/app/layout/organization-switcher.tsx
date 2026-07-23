import { ChevronDown } from "lucide-react";
import type { ShellOrganization } from "@/shared/types/shell-navigation";
import { cn } from "@/shared/lib/utils";

type OrganizationSwitcherProps = {
  organization: ShellOrganization | null;
  className?: string;
};

/**
 * Displays current organization. Switching is intentionally not implemented yet.
 */
export function OrganizationSwitcher({
  organization,
  className,
}: OrganizationSwitcherProps) {
  if (!organization) {
    return (
      <div
        className={cn(
          "rounded-[var(--radius)] px-2 py-2 text-[length:var(--text-label)] text-sidebar-muted",
          className,
        )}
      >
        No organization loaded
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex w-full items-center gap-3 rounded-[var(--radius)] px-2 py-2",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius)] bg-sidebar-accent text-[length:var(--text-caption)] font-semibold text-sidebar-accent-foreground"
      >
        {organization.initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[length:var(--text-label)] font-medium text-sidebar-foreground">
          {organization.name}
        </p>
        <p className="truncate text-[length:var(--text-caption)] text-sidebar-muted">
          Organization
        </p>
      </div>
      <ChevronDown
        className="size-4 shrink-0 text-sidebar-muted"
        aria-hidden="true"
      />
      <span className="sr-only">
        Organization switching will be available in a future release. Current
        organization: {organization.name}.
      </span>
    </div>
  );
}
