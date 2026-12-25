export function collectAtDoor(order) {
  let fare;
  try { fare = typeof order.fare_details === 'string' ? JSON.parse(order.fare_details) : order.fare_details; } catch { return 0; }
  if (fare?.deliveryPayment !== 'door') return 0;
  const value = Number(fare.collectAtDoor);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}
export function courierLedgerAmount(order, gross, commission) {
  return gross - commission - collectAtDoor(order);
}
