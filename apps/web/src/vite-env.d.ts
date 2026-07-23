/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_DASHBOARD_BRAIN_ID?: string;
  readonly VITE_WORKSPACE_FIXTURES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
