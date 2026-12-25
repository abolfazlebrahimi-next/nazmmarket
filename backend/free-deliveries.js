export async function freeDeliveryBalance(tx,userId) {
  const granted=Number((await tx.get("SELECT COALESCE(SUM(quantity),0) n FROM free_delivery_grants WHERE user_id=?",[userId])).n);
  const used=Number((await tx.get("SELECT COUNT(*) n FROM free_delivery_uses u JOIN orders o ON o.id COLLATE utf8mb4_unicode_ci=u.order_id COLLATE utf8mb4_unicode_ci WHERE u.user_id=? AND o.status<>0",[userId])).n);
  return Math.max(0,granted-used);
}
// Caller must lock the users row and insert the order in the same transaction.
export async function reserveFreeDelivery(tx,userId,orderId) {
  await tx.run("INSERT INTO free_delivery_uses (order_id,user_id,created_at) VALUES (?,?,?)",[orderId,userId,new Date().toISOString()]);
}
