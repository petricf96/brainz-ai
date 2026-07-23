export type CreateBrainResponse = {
  id: string;
  organizationId: string;
  name: string;
  status: "ACTIVE";
  membership: {
    userId: string;
    role: "ADMIN";
  };
  createdAt: string;
};
