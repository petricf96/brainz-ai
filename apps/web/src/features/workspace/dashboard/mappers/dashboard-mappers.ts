import type { KnowledgeProposalListItem, SourceListItem } from "@brainz/contracts";
import { presentProcessingStatus } from "@/features/workspace/dashboard/mappers/processing-status";
import { formatRelativeTime } from "@/shared/lib/datetime";

export type AttentionKind = "proposal" | "failed-source";

export type AttentionViewItem = {
  id: string;
  kind: AttentionKind;
  title: string;
  description: string;
  hrefFeature: "proposals" | "processing" | "sources";
  createdAtLabel: string;
  createdAtAbsolute: string;
  statusLabel: string;
};

export function mapPendingProposalToAttention(
  item: KnowledgeProposalListItem,
): AttentionViewItem {
  const time = formatRelativeTime(item.createdAt);
  return {
    id: item.id,
    kind: "proposal",
    title: item.title,
    description: `Proposal awaiting review · ${item.type.toLowerCase()}`,
    hrefFeature: "proposals",
    createdAtLabel: time.label,
    createdAtAbsolute: time.absolute,
    statusLabel: "Pending review",
  };
}

export function mapFailedSourceToAttention(
  item: SourceListItem,
): AttentionViewItem {
  const time = formatRelativeTime(item.createdAt);
  const status = presentProcessingStatus(item.processing.status);
  return {
    id: item.id,
    kind: "failed-source",
    title: item.title?.trim() || "Untitled source",
    description: status.description,
    hrefFeature: "processing",
    createdAtLabel: time.label,
    createdAtAbsolute: time.absolute,
    statusLabel: status.label,
  };
}

export type ProcessingViewItem = {
  id: string;
  title: string;
  statusLabel: string;
  statusTone: ReturnType<typeof presentProcessingStatus>["tone"];
  description: string;
  meta: string;
  createdAtLabel: string;
  createdAtAbsolute: string;
};

export function mapSourceToProcessingRow(
  item: SourceListItem,
): ProcessingViewItem {
  const status = presentProcessingStatus(item.processing.status);
  const time = formatRelativeTime(item.createdAt);
  const attempt =
    item.processing.attemptNumber != null
      ? `Attempt ${item.processing.attemptNumber}`
      : null;
  const model = [item.processing.provider, item.processing.model]
    .filter(Boolean)
    .join(" · ");

  return {
    id: item.id,
    title: item.title?.trim() || "Untitled source",
    statusLabel: status.label,
    statusTone: status.tone,
    description: status.description,
    meta: [attempt, model].filter(Boolean).join(" · "),
    createdAtLabel: time.label,
    createdAtAbsolute: time.absolute,
  };
}

export type RecentSourceViewItem = {
  id: string;
  title: string;
  preview: string;
  statusLabel: string;
  createdAtLabel: string;
  createdAtAbsolute: string;
};

export function mapSourceToRecentItem(
  item: SourceListItem,
): RecentSourceViewItem {
  const time = formatRelativeTime(item.createdAt);
  const status = presentProcessingStatus(item.processing.status);
  return {
    id: item.id,
    title: item.title?.trim() || "Untitled source",
    preview: item.contentPreview,
    statusLabel: status.label,
    createdAtLabel: time.label,
    createdAtAbsolute: time.absolute,
  };
}
