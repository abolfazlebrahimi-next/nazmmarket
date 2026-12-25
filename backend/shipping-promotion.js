export function sellerShippingDiscount(store, goodsAfterDiscount, deliveryFee, mode) {
  const threshold = Number(store?.free_delivery_min);
  return mode !== 'pickup' && Number.isSafeInteger(threshold) && threshold > 0 && goodsAfterDiscount >= threshold ? deliveryFee : 0;
}
