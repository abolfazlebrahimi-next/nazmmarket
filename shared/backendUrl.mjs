// Public API endpoint, not a credential. VITE_API_URL may override it per build.
export const DEFAULT_API_BASE = "https://37.152.188.177/api";
export function normalizeApiBase(value) {
  const base = typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";
  return base || DEFAULT_API_BASE;
}
export function joinApiUrl(base, path = "") {
  return normalizeApiBase(base) + (path ? "/" + path.replace(/^\/+/, "") : "");
}
// Backend responses intentionally store public uploads as /api/uploads/... .
// Resolve only those media URLs; never rewrite external images, user text or blobs.
export function resolveApiMedia(value, base) {
  if (typeof value === "string")
    return value.startsWith("/api/uploads/") ? joinApiUrl(base, value.slice(5)) : value;
  if (Array.isArray(value)) return value.map((item) => resolveApiMedia(item, base));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveApiMedia(item, base)]));
  return value;
}
