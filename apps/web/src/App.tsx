import { useEffect, useState } from "react";
import type { HealthResponse } from "@brainz/contracts";

type ConnectionState =
  | { status: "loading" }
  | { status: "connected"; data: HealthResponse }
  | { status: "error"; message: string; data?: HealthResponse };

function getApiBaseUrl(): string {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error("VITE_API_BASE_URL is not configured");
  }

  return apiBaseUrl.replace(/\/$/, "");
}

export function App() {
  const [connectionState, setConnectionState] = useState<ConnectionState>({
    status: "loading",
  });

  useEffect(() => {
    const controller = new AbortController();

    async function fetchHealth(): Promise<void> {
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/health`, {
          signal: controller.signal,
        });

        const data = (await response.json()) as HealthResponse;

        if (response.ok && data.status === "ok") {
          setConnectionState({ status: "connected", data });
          return;
        }

        setConnectionState({
          status: "error",
          message: `API unavailable (database: ${data.database})`,
          data,
        });
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        const message =
          error instanceof Error ? error.message : "Unknown error occurred";
        setConnectionState({ status: "error", message });
      }
    }

    void fetchHealth();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <main
      style={{
        fontFamily: "system-ui, sans-serif",
        margin: "2rem auto",
        maxWidth: "32rem",
        padding: "0 1rem",
      }}
    >
      <h1>BRAINZ</h1>
      <p>Local development web application.</p>

      {connectionState.status === "loading" && <p>Checking API connection...</p>}

      {connectionState.status === "connected" && (
        <p>
          API connected: {connectionState.data.service} (
          {connectionState.data.status}, database: {connectionState.data.database})
        </p>
      )}

      {connectionState.status === "error" && (
        <p>
          API connection failed: {connectionState.message}
          {connectionState.data && (
            <>
              {" "}
              (service: {connectionState.data.service}, database:{" "}
              {connectionState.data.database})
            </>
          )}
        </p>
      )}
    </main>
  );
}
