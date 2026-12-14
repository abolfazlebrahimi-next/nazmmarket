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
export const API_BASE = normalizeApiBase(
  typeof env?.VITE_API_URL === "string" && env.VITE_API_URL.trim()
    ? env.VITE_API_URL
    : undefined,
);
export const apiUrl = (path: string) => joinApiUrl(API_BASE, path);
export const apiMedia = <T>(data: T): T => resolveApiMedia(data, API_BASE);
