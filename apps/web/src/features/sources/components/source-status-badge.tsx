import { cn } from "@/shared/lib/utils";
import {
  processingStatusLabel,
  sourceStatusLabel,
  sourceTypeLabel,
} from "@/features/sources/model/source-presentation";
import { Badge, processingStatusTone } from "@/ui/badge";
import type {
  ProcessingRunStatus,
  SourceProcessingStatusFilter,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";

type ProcessingStatusBadgeProps = {
  status: ProcessingRunStatus | SourceProcessingStatusFilter | null | undefined;
  className?: string;
};

export function ProcessingStatusBadge({
  status,
  className,
}: ProcessingStatusBadgeProps) {
  return (
    <Badge tone={processingStatusTone(status)} className={className}>
      {processingStatusLabel(status)}
    </Badge>
  );
}

export function SourceTypeBadge({
  type,
  className,
}: {
  type: SourceType;
  className?: string;
}) {
  return (
    <Badge tone="neutral" className={cn(className)}>
      {sourceTypeLabel(type)}
    </Badge>
  );
}

export function SourceStatusBadge({
  status,
  className,
}: {
  status: SourceStatus;
  className?: string;
}) {
  return (
    <Badge
      tone={status === "ARCHIVED" ? "warning" : "neutral"}
      className={className}
    >
      {sourceStatusLabel(status)}
    </Badge>
  );
}
