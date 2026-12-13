import { commissionBreakdown } from "../shared/commission.mjs";
// The caller holds the customer row lock and checks non-cancelled orders.
// Free shipping is funded by the platform; courier gross fare is unchanged.
export function checkoutBenefits({
  goods,
  quotedDelivery,
  hasPriorOrder,
  registeredAt,
  now = Date.now(),
}) {
  if (!Number.isSafeInteger(quotedDelivery) || quotedDelivery < 0)
    throw new Error("Invalid delivery");
  const customerFee = commissionBreakdown(
    goods,
    hasPriorOrder ? registeredAt : null,
    now,
  );
  return {
    delivery: hasPriorOrder ? quotedDelivery : 0,
    customerFee,
    courierGross: quotedDelivery,
    firstPurchaseFree: !hasPriorOrder,
  };
}
