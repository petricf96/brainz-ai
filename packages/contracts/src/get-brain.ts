import type { BrainAccessRole, BrainStatus } from "./list-organization-brains";

export type BrainDetail = {
  id: string;
  organizationId: string;
  name: string;
  status: BrainStatus;
  accessRole: BrainAccessRole;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type GetBrainResponse = BrainDetail;
