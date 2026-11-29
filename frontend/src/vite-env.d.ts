/// <reference types="vite/client" />

declare global {
  const __BUILD_INFO__: {
    appVersion: string | null;
    gitRef: string | null;
    vercelEnv: string | null;
  };
}

export {};
