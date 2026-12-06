export const DEFAULT_API_BASE: string;
export function normalizeApiBase(value?: string): string;
export function joinApiUrl(base: string, path?: string): string;
export function resolveApiMedia<T>(value: T, base: string): T;
