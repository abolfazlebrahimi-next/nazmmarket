// Monetary amounts are integer toman. Pass the role-specific grace start:
// customer registration, seller first paid sale, courier first accepted trip.
// Fees are snapshotted per order/claim, never recomputed for history.
export const GRACE_MS = 30 * 24 * 60 * 60 * 1000;
export const COMMISSION_PERCENT = 5;
export function commissionRate(createdAt, now = Date.now()) {
  if (typeof createdAt !== "string" || !createdAt.trim()) return 0;
  const start = Date.parse(createdAt);
  if (!Number.isFinite(start) || !Number.isFinite(now)) return 0;
  return now >= start + GRACE_MS ? COMMISSION_PERCENT : 0;
}
export function commissionAmount(gross, rate) {
  if (!Number.isSafeInteger(gross) || gross < 0 || ![0,5].includes(rate)) throw new Error("Invalid commission basis");
  return Math.round(gross * rate / 100);
}
export function commissionBreakdown(gross, createdAt, now = Date.now()) {
  const rate = commissionRate(createdAt, now), amount = commissionAmount(gross, rate);
  return { rate, amount, net: gross - amount };
}
