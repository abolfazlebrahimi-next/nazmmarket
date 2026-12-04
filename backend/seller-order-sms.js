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

export function sellerOrderMessage(order, event = "placed") {
  const items = typeof order.items === "string" ? JSON.parse(order.items) : order.items;
  return [
    "فروشنده عزیز",
    event === "cancelled" ? "سفارش لغو شد" : "سفارش جدید دارید",
    `شماره سفارش: ${order.id}`,
    ...items.map((item) => `${item.qty} عدد ${item.name}`),
    `مبلغ نهایی سفارش: ${Number(order.total).toLocaleString("fa-IR")} تومان`,
    event === "cancelled"
      ? "این سفارش لغو شده است؛ لطفاً آن را آماده یا ارسال نکنید."
      : "لطفاً سفارش را در پنل فروشنده تأیید کنید.",
    "💙",
  ].join("\n");
}

// Called only after the order transaction commits. Notification failures must
// never turn a successfully placed/paid order into an API error or retry it.
export async function notifySellerOrder(db, sellerId, order, event = "placed") {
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
  try {
    const seller = await db.get("SELECT phone FROM seller_accounts WHERE id=?", [sellerId]);
    if (!seller?.phone) throw new Error("missing recipient");
    const response = await fetch(config.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ from: config.from, to: seller.phone, text: sellerOrderMessage(order, event) }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const payload = await response.json().catch(() => null);
    // The simple API returns recId on acceptance; status alone is not a receipt.
    if (!response.ok || !/^\d+$/.test(String(payload?.recId ?? "")) || Number(payload.recId) <= 0)
      throw new Error("provider rejected message");
    return true;
  } catch {
    console.warn("[seller-order-sms] send failed");
    return false;
  }
}
