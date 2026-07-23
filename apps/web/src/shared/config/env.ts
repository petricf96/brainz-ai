export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;

  // Empty string is valid (same-origin / Vite proxy). Undefined means misconfiguration.
  if (configured === undefined) {
    throw new Error("VITE_API_BASE_URL is not configured");
  }

  return String(configured).replace(/\/$/, "");
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalized}`;
}
