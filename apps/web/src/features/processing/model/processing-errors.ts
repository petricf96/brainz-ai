import { isApiError } from "@/api/errors/api-error";

export function mapProcessingError(error: unknown): string {
  if (!isApiError(error)) {
    return "Something went wrong. Try again.";
  }

  switch (error.status) {
    case 400:
      return "Invalid processing filters. Reset filters and try again.";
    case 403:
      return "You do not have access to this Brain.";
    case 404:
      return "This Brain is unavailable.";
    case 409:
      return "This Brain is archived.";
    default:
      return error.message || "Could not load processing runs.";
  }
}
