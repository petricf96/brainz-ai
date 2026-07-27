import type { MemoryStatus } from "@brainz/contracts";
import { Badge } from "@/ui/badge";
import {
  memoryStatusLabel,
  memoryStatusTone,
} from "@/features/memories/model/memory-presentation";
import { cn } from "@/shared/lib/utils";

type MemoryStatusBadgeProps = {
  status: MemoryStatus | string | null | undefined;
  className?: string;
};

export function MemoryStatusBadge({
  status,
  className,
}: MemoryStatusBadgeProps) {
  return (
    <Badge tone={memoryStatusTone(status)} className={cn(className)}>
      {memoryStatusLabel(status)}
    </Badge>
  );
}
