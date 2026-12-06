import { joinApiUrl, normalizeApiBase, resolveApiMedia } from "./backendUrl.mjs";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const API_BASE = normalizeApiBase(env?.VITE_API_URL);
export const apiUrl = (path: string) => joinApiUrl(API_BASE, path);
export const apiMedia = <T,>(data: T): T => resolveApiMedia(data, API_BASE);
