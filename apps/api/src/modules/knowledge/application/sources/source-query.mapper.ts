import type {
  ProcessingRunListItem,
  ProcessingRunStatus,
  ProcessingRunSummary,
  ProcessingRunTrigger,
  SourceListItem,
  SourceStatus,
  SourceType,
} from "@brainz/contracts";
import { buildContentPreview } from "../shared/content-preview";

export type SourceListQueryRow = {
  id: string;
  type: SourceType;
  status: SourceStatus;
  title: string | null;
  content: string;
  submitted_by_id: string;
  created_at: Date;
  latest_run_id: string | null;
  latest_status: ProcessingRunStatus | null;
  latest_trigger: ProcessingRunTrigger | null;
  latest_attempt_number: number | null;
  latest_provider: string | null;
  latest_model: string | null;
  latest_completed_at: Date | null;
  proposal_count: number;
};

export function mapSourceListItem(row: SourceListQueryRow): SourceListItem {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    title: row.title,
    contentPreview: buildContentPreview(row.content),
    submittedById: row.submitted_by_id,
    createdAt: row.created_at.toISOString(),
    processing: {
      latestRunId: row.latest_run_id,
      status: row.latest_status,
      trigger: row.latest_trigger,
      attemptNumber: row.latest_attempt_number,
      provider: row.latest_provider,
      model: row.latest_model,
      proposalCount: Number(row.proposal_count),
      completedAt: row.latest_completed_at?.toISOString() ?? null,
    },
  };
}

export function mapProcessingRunSummary(run: {
  id: string;
  status: ProcessingRunStatus;
  trigger: ProcessingRunTrigger;
  attemptNumber: number;
  provider: string | null;
  model: string | null;
  errorCode: string | null;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  failedAt: Date | null;
}): ProcessingRunSummary {
  return {
    id: run.id,
    status: run.status,
    trigger: run.trigger,
    attemptNumber: run.attemptNumber,
    provider: run.provider,
    model: run.model,
    errorCode: run.errorCode,
    createdAt: run.createdAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    completedAt: run.completedAt?.toISOString() ?? null,
    failedAt: run.failedAt?.toISOString() ?? null,
  };
}

export function mapProcessingRunListItem(run: {
  id: string;
  status: ProcessingRunStatus;
  trigger: ProcessingRunTrigger;
  attemptNumber: number;
  provider: string | null;
  model: string | null;
  errorCode: string | null;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  failedAt: Date | null;
  _count: { knowledgeProposals: number };
}): ProcessingRunListItem {
  return {
    id: run.id,
    status: run.status,
    trigger: run.trigger,
    attemptNumber: run.attemptNumber,
    provider: run.provider,
    model: run.model,
    error:
      run.errorCode === null
        ? null
        : {
            code: run.errorCode,
          },
    proposalCount: run._count.knowledgeProposals,
    createdAt: run.createdAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    completedAt: run.completedAt?.toISOString() ?? null,
    failedAt: run.failedAt?.toISOString() ?? null,
  };
}
