import { Link } from "@tanstack/react-router";
import { Button } from "@/ui/button";

type QuickActionsProps = {
  brainId: string;
};

export function QuickActions({ brainId }: QuickActionsProps) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      <li>
        <Button asChild variant="outline" className="h-auto min-h-11 w-full justify-start px-3 py-3">
          <Link to="/brains/$brainId/sources" params={{ brainId }}>
            <span className="flex flex-col items-start gap-0.5 text-left">
              <span className="text-[length:var(--text-label)] font-medium">
                View Sources
              </span>
              <span className="text-[length:var(--text-caption)] font-normal text-text-secondary">
                Open the Sources list for this Brain
              </span>
            </span>
          </Link>
        </Button>
      </li>
      <li>
        <Button asChild variant="outline" className="h-auto min-h-11 w-full justify-start px-3 py-3">
          <Link to="/brains/$brainId/proposals" params={{ brainId }}>
            <span className="flex flex-col items-start gap-0.5 text-left">
              <span className="text-[length:var(--text-label)] font-medium">
                Review Proposals
              </span>
              <span className="text-[length:var(--text-caption)] font-normal text-text-secondary">
                Open proposals awaiting review
              </span>
            </span>
          </Link>
        </Button>
      </li>
      <li>
        <Button asChild variant="outline" className="h-auto min-h-11 w-full justify-start px-3 py-3">
          <Link to="/brains/$brainId/processing" params={{ brainId }}>
            <span className="flex flex-col items-start gap-0.5 text-left">
              <span className="text-[length:var(--text-label)] font-medium">
                View Processing
              </span>
              <span className="text-[length:var(--text-caption)] font-normal text-text-secondary">
                Check processing status
              </span>
            </span>
          </Link>
        </Button>
      </li>
      <li>
        <Button asChild variant="outline" className="h-auto min-h-11 w-full justify-start px-3 py-3">
          <Link to="/brains/$brainId/overview" params={{ brainId }}>
            <span className="flex flex-col items-start gap-0.5 text-left">
              <span className="text-[length:var(--text-label)] font-medium">
                Open Brain
              </span>
              <span className="text-[length:var(--text-caption)] font-normal text-text-secondary">
                Go to the Brain overview
              </span>
            </span>
          </Link>
        </Button>
      </li>
    </ul>
  );
}
