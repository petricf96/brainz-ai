export type WriteAuditRecordInput = {
  action: string;
  actor: {
    type: "USER" | "SYSTEM";
    id?: string;
  };
  scope?: {
    organizationId?: string;
    brainId?: string;
  };
  resource: {
    type: string;
    id?: string;
  };
  outcome: "SUCCESS" | "FAILURE";
  metadata?: Record<string, unknown>;
  occurredAt?: Date;
};
