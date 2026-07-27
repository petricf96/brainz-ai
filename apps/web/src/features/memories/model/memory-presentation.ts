import type { MemoryStatus, MemoryType } from "@brainz/contracts";
import { isApiError } from "@/api/errors/api-error";

export function memoryStatusLabel(
  status: MemoryStatus | string | null | undefined,
): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "ARCHIVED":
      return "Archived";
    default:
      return "Unknown status";
  }
}

export function memoryStatusTone(
  status: MemoryStatus | string | null | undefined,
): "neutral" | "info" | "success" | "warning" | "danger" {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "ARCHIVED":
      return "neutral";
    default:
      return "neutral";
  }
}

export function memoryTypeLabel(
  type: MemoryType | string | null | undefined,
): string {
  switch (type) {
    case "FACT":
      return "Fact";
    case "DECISION":
      return "Decision";
    case "PROCEDURE":
      return "Procedure";
    default:
      return "Unknown type";
  }
}

export function memoryDisplayTitle(
  title: string | null | undefined,
  type?: MemoryType | string | null,
): string {
  const trimmed = title?.trim();
  if (trimmed) {
    return trimmed;
  }
  switch (type) {
    case "FACT":
      return "Trusted fact memory";
    case "DECISION":
      return "Trusted decision memory";
    case "PROCEDURE":
      return "Trusted procedure memory";
    default:
      return "Memory detail";
  }
}

export function sourceTitleFallback(title: string | null | undefined): string {
  const trimmed = title?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "Untitled source";
}

export function mapMemoryError(error: unknown): string {
  if (isApiError(error)) {
    if (error.code === "NOT_FOUND") {
      return "This Memory could not be found.";
    }
    if (error.code === "FORBIDDEN") {
      return "You do not have permission to view this Memory.";
    }
    if (error.code === "CONFLICT") {
      const lower = error.message.toLowerCase();
      if (lower.includes("archived")) {
        return "This Brain is archived. Memory is not available.";
      }
      return error.message;
    }
    if (error.code === "VALIDATION") {
      return error.message || "Invalid Memory filters.";
    }
    return error.message || "Something went wrong. Try again.";
  }

  return "Something went wrong. Try again.";
}
