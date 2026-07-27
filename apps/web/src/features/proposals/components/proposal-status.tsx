import type { KnowledgeProposalStatus } from "@brainz/contracts";
import { Badge } from "@/ui/badge";
import {
  proposalStatusLabel,
  proposalStatusTone,
} from "@/features/proposals/model/proposal-presentation";
import { cn } from "@/shared/lib/utils";

type ProposalStatusBadgeProps = {
  status: KnowledgeProposalStatus | string | null | undefined;
  className?: string;
};

export function ProposalStatusBadge({
  status,
  className,
}: ProposalStatusBadgeProps) {
  return (
    <Badge tone={proposalStatusTone(status)} className={cn(className)}>
      {proposalStatusLabel(status)}
    </Badge>
  );
}
