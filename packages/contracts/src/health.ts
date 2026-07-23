export type HealthResponse = {
  status: "ok" | "error";
  service: "brainz-api";
  database: "connected" | "disconnected";
};
