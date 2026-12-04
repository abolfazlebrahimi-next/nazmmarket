export const SERVICE_CENTERS: [string, number, number][];
export const SERVICE_RADIUS_KM: number;
export function serviceCity(lat: unknown, lng: unknown): string | null;
export function addressInServiceArea(address?: {city?: string; lat?: unknown; lng?: unknown} | null): boolean;
