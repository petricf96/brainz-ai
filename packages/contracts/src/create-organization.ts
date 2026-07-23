export type CreateOrganizationResponse = {
  id: string;
  name: string;
  status: "ACTIVE";
  owner: {
    userId: string;
    role: "OWNER";
  };
  createdAt: string;
};
