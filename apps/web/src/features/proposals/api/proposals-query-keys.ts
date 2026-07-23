export const proposalsQueryKeys = {
  all: ["proposals"] as const,
  lists: () => [...proposalsQueryKeys.all, "list"] as const,
  list: (
    brainId: string,
    filters: { status?: string; limit?: number } = {},
  ) => [...proposalsQueryKeys.lists(), brainId, filters] as const,
  pending: (brainId: string, limit = 10) =>
    proposalsQueryKeys.list(brainId, {
      status: "PENDING_REVIEW",
      limit,
    }),
};
