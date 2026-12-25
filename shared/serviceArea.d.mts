export const SERVICE_POINTS: [number, number][];
export const SERVICE_POLYGON: [number, number][];
export function serviceCity(lat: unknown, lng: unknown): string | null;
export function addressInServiceArea(address?: {city?: string; lat?: unknown; lng?: unknown} | null): boolean;
