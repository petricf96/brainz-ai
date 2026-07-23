import { randomBytes } from "node:crypto";
import { hostname } from "node:os";

export function createProcessingWorkerId(): string {
  const host = hostname().slice(0, 40);
  const suffix = randomBytes(4).toString("hex");
  return `${host}:${process.pid}:${suffix}`.slice(0, 120);
}
