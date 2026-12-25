import crypto from "node:crypto";
const API = "https://a.bezanbecard.com/v1";
export function paymentConfig() {
  const key = String(process.env.BEZANBECARD_SECRET_KEY || "").trim();
  const mode = process.env.BEZANBECARD_MODE || "live";
  if (
    !["live", "test"].includes(mode) ||
    !key.startsWith(`sk_${mode}_`) ||
    (process.env.NODE_ENV === "production" && mode !== "live")
  )
    throw Object.assign(
      new Error("حالت و کلید سرویس پرداخت پیکربندی نشده‌اند."),
      { status: 503 },
    );
  let origin;
  try {
    origin = new URL(process.env.PAYMENT_RETURN_ORIGIN || "https://my.nazarabadshop.ir");
  } catch {}
  if (
    !/^sk_(live|test)_[A-Za-z0-9_-]+$/.test(key) ||
    !origin ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/" ||
    !(
      origin.protocol === "https:" ||
      (key.startsWith("sk_test_") && origin.protocol === "http:")
    )
  )
    throw Object.assign(
      new Error("پرداخت بزن‌به‌کارت هنوز در تنظیمات سرور فعال نشده است."),
      { status: 503 },
    );
  return { key, origin: origin.origin, live: key.startsWith("sk_live_") };
}
export async function paymentRequest(path, body, idempotencyKey) {
  const { key } = paymentConfig();
  try {
    const response = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        "Bezanbecard-Version": "2026-10-01",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    if (!response.ok) throw new Error("provider_error");
    return data;
  } catch {
    throw Object.assign(
      new Error(
        "ارتباط با سرویس پرداخت برقرار نشد؛ دوباره وضعیت همان سفارش را بررسی کنید.",
      ),
      { status: 502 },
    );
  }
}
export function checkoutUrl(value) {
  try {
    const u = new URL(value);
    if (
      u.origin === "https://bezanbecard.com" &&
      /^\/pay\/[A-Za-z0-9_-]+$/.test(u.pathname) &&
      !u.username &&
      !u.password &&
      !u.hash &&
      !u.search
    )
      return u.href;
  } catch {}
  throw Object.assign(new Error("نشانی پرداخت معتبر نیست."), { status: 502 });
}
export function validatePayment(p, attempt, live) {
  if (
    !p ||
    !/^pay_[A-Za-z0-9]+$/.test(p.id) ||
    p.id !== attempt.provider_id ||
    p.reference !== attempt.order_id ||
    p.amount !== Number(attempt.amount_rial) ||
    p.currency !== "irr" ||
    p.livemode !== live
  )
    throw Object.assign(
      new Error(
        "مشخصات پرداخت با سفارش هم‌خوانی ندارد؛ با پشتیبانی تماس بگیرید.",
      ),
      { status: 409 },
    );
}
export function validWebhook(
  raw,
  header,
  secret,
  now = Math.floor(Date.now() / 1000),
) {
  if (!secret || !secret.startsWith("whsec_") || !Buffer.isBuffer(raw))
    return false;
  const parts = String(header || "")
    .split(",")
    .map((p) => p.trim().split("="));
  const t = parts.find((p) => p[0] === "t")?.[1];
  if (!/^\d+$/.test(t || "") || Math.abs(now - Number(t)) > 300) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(t + ".")
    .update(raw)
    .digest();
  return parts
    .filter((p) => p[0] === "v1")
    .some(
      (p) =>
        /^[a-f0-9]{64}$/.test(p[1] || "") &&
        crypto.timingSafeEqual(Buffer.from(p[1], "hex"), expected),
    );
}
