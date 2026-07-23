export type RequireBrainAccessInput = {
  brainId: string;
  actorUserId: string;
};

export type RequireEditorAccessInput = RequireBrainAccessInput;
export type RequireViewerAccessInput = RequireBrainAccessInput;

export type BrainAccessContext = {
  brainId: string;
  organizationId: string;
  actorUserId: string;
};

export type BrainEditorAccessContext = BrainAccessContext;
export type BrainViewerAccessContext = BrainAccessContext;
