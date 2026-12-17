import {
  joinApiUrl,
  normalizeApiBase,
  resolveApiMedia,
} from "./backendUrl.mjs";

const env = (
  import.meta as unknown as {
    env?: Record<string, string | boolean | undefined>;
  }
).env;
// Legacy /api settings must not silently route a deployed panel to its own host.
// Explicit absolute staging/production overrides remain supported.
const configuredBase = typeof env?.VITE_API_URL === "string" ? env.VITE_API_URL.trim() : "";
export const API_BASE = normalizeApiBase(
  configuredBase.replace(/\/+$/, "") === "/api" ? undefined : configuredBase,
);
export const apiUrl = (path: string) => joinApiUrl(API_BASE, path);
export const apiMedia = <T>(data: T): T => resolveApiMedia(data, API_BASE);
