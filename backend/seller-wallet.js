import {db} from "./db.js";
export async function sellerWallet(sellerId, tx=db) {
  // Only completed, platform-paid sales may be withdrawn. Cash received by a
  // store is not platform-held money and must never be paid to the store twice.
  const goods = Number((await tx.get("SELECT COALESCE(SUM(o.seller_net_amount),0) n FROM orders o JOIN stores s ON s.id=o.store_id WHERE s.seller_id=? AND o.status=5 AND o.payment_status='paid' AND o.seller_net_amount IS NOT NULL",[sellerId])).n);
  const delivery=Number((await tx.get("SELECT COALESCE(SUM(l.amount),0) n FROM seller_ledger l JOIN orders o ON o.id COLLATE utf8mb4_unicode_ci=l.order_id COLLATE utf8mb4_unicode_ci WHERE l.seller_id=? AND l.kind='delivery_fee' AND o.status=5 AND o.payment_status='paid'",[sellerId])).n);
  const reserved=Number((await tx.get("SELECT COALESCE(SUM(amount),0) n FROM seller_withdrawals WHERE seller_id=? AND status IN ('pending','paid')",[sellerId])).n);
  return {earned:goods+delivery,goodsEarned:goods,deliveryEarned:delivery,reserved,available:Math.max(0,goods+delivery-reserved)};
}
