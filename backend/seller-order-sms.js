import { saleUnit } from './product-units.js';
import crypto from "node:crypto";
// Credentials stay server-side. Never log the endpoint, recipient or message.
function smsConfig() {
  const configured = process.env.MELIPAYAMAK_ORDER_SMS_URL?.trim();
  const from = process.env.MELIPAYAMAK_ORDER_SMS_FROM?.trim();
  if (!configured || !from) return null;
  try {
    const url = new URL(configured);
    if (url.protocol !== "https:" || url.hostname !== "console.melipayamak.com" ||
        (url.port && url.port !== "443") || url.username || url.password ||
        url.search || url.hash || !/^\/api\/send\/simple\/[^/]+$/.test(url.pathname))
      return null;
    return { url, from };
  } catch {
    return null;
  }
}

export function sellerOrderMessage(order) {
  const items = typeof order.items === "string" ? JSON.parse(order.items) : order.items;
  return [
    "فروشنده عزیز",
    "سفارش جدید دارید",
    `شماره سفارش: ${order.id}`,
    ...items.map((item) => `${item.qty} ${saleUnit(item.unit)} ${item.name}`),
    `مبلغ نهایی سفارش: ${Number(order.total).toLocaleString("fa-IR")} تومان`,
    "لطفاً سفارش را در پنل فروشنده تأیید کنید.",
    "💙",
  ].join("\n");
}

// Called only after the order transaction commits. Notification failures must
// never turn a successfully placed/paid order into an API error or retry it.
export async function notifySellerOrder(db, sellerId, order) {
  const config = smsConfig();
  if (!config) {
    const missing = ["MELIPAYAMAK_ORDER_SMS_URL", "MELIPAYAMAK_ORDER_SMS_FROM"]
      .filter((name) => !process.env[name]?.trim());
    console.warn("[seller-order-sms] not configured", {
      reason: missing.length ? "missing_environment_variables" : "invalid_simple_api_url",
      missing,
    });
    return false;
  }
  const requestId = crypto.randomUUID(), startedAt = Date.now();
  let stage = "recipient_lookup";
  try {
    const seller = await db.get("SELECT phone FROM seller_accounts WHERE id=?", [sellerId]);
    if (!seller?.phone) throw new Error("missing recipient");
    stage = "provider_request";
    const response = await fetch(config.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ from: config.from, to: seller.phone, text: sellerOrderMessage(order) }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const payload = await response.json().catch(() => null);
    // The simple API returns recId on acceptance; status alone is not a receipt.
    if (!response.ok || !/^\d+$/.test(String(payload?.recId ?? "")) || Number(payload.recId) <= 0)
      {
        console.warn("[seller-order-sms] provider rejected", {requestId, httpStatus:response.status, elapsedMs:Date.now()-startedAt, deliveryConfirmed:false});
        return false;
      }
    console.info("[seller-order-sms] provider accepted", {requestId, receiptId:String(payload.recId), elapsedMs:Date.now()-startedAt, deliveryConfirmed:false});
    return true;
  } catch (error) {
    const rawCode = error?.cause?.code ?? error?.code;
    const errorCode = typeof rawCode === "string" && /^[A-Z0-9_]{1,40}$/.test(rawCode) ? rawCode : "unavailable";
    console.warn("[seller-order-sms] send failed", {requestId, stage, elapsedMs:Date.now()-startedAt, errorCode});
    return false;
  }
}
