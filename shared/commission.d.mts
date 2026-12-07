export const GRACE_MS: number;
export const COMMISSION_PERCENT: number;
export function commissionRate(createdAt?: string | null, now?: number): number;
export function commissionAmount(gross: number, rate: number): number;
export function commissionBreakdown(gross: number, createdAt?: string | null, now?: number): {rate:number;amount:number;net:number};
