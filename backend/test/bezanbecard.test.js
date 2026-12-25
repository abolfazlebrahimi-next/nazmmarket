import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  paymentConfig,
  checkoutUrl,
  validatePayment,
  validWebhook,
} from "../bezanbecard.js";
const saved = {
  key: process.env.BEZANBECARD_SECRET_KEY,
  origin: process.env.PAYMENT_RETURN_ORIGIN,
};
test("online checkout requires a server key and a configured return origin", () => {
  delete process.env.BEZANBECARD_SECRET_KEY;
  assert.throws(() => paymentConfig());
  process.env.BEZANBECARD_MODE = "test";
  process.env.BEZANBECARD_SECRET_KEY = "sk_test_fixture";
  process.env.PAYMENT_RETURN_ORIGIN = "http://localhost:5173";
  assert.equal(paymentConfig().live, false);
  process.env.BEZANBECARD_MODE = "live";
  process.env.BEZANBECARD_SECRET_KEY = "sk_live_fixture";
  assert.throws(() => paymentConfig());
  process.env.PAYMENT_RETURN_ORIGIN = "https://shop.example";
  assert.equal(paymentConfig().origin, "https://shop.example");
  for (const url of [
    "https://bad.example/pay/a",
    "javascript:alert(1)",
    "https://bezanbecard.com.evil/pay/a",
    "https://bezanbecard.com/pay/a?redirect=x",
  ])
    assert.throws(() => checkoutUrl(url));
  assert.equal(
    checkoutUrl("https://bezanbecard.com/pay/test123"),
    "https://bezanbecard.com/pay/test123",
  );
});
test("provider id, order, amount, currency and mode must all match", () => {
  const a = { provider_id: "pay_Test1", order_id: "O1", amount_rial: 1250000 };
  const p = {
    id: a.provider_id,
    reference: a.order_id,
    amount: 1250000,
    currency: "irr",
    livemode: true,
  };
  assert.doesNotThrow(() => validatePayment(p, a, true));
  for (const changed of [
    { id: "pay_other" },
    { reference: "other" },
    { amount: 125000 },
    { currency: "usd" },
    { livemode: false },
  ])
    assert.throws(() => validatePayment({ ...p, ...changed }, a, true));
});
test("webhook signature binds exact raw bytes, time and secret", () => {
  const secret = "whsec_test_fixture",
    raw = Buffer.from('{"id":"evt_test"}'),
    now = 1800000000;
  const sign = (t, b = raw) =>
    crypto.createHmac("sha256", secret).update(`${t}.`).update(b).digest("hex");
  assert.equal(
    validWebhook(raw, `t=${now},v1=${sign(now)}`, secret, now),
    true,
  );
  assert.equal(
    validWebhook(
      raw,
      `t=${now},v1=${"0".repeat(64)},v1=${sign(now)}`,
      secret,
      now,
    ),
    true,
  );
  assert.equal(
    validWebhook(
      Buffer.from('{ "id":"evt_test"}'),
      `t=${now},v1=${sign(now)}`,
      secret,
      now,
    ),
    false,
  );
  for (const t of [now - 301, now + 301])
    assert.equal(validWebhook(raw, `t=${t},v1=${sign(t)}`, secret, now), false);
  assert.equal(
    validWebhook(raw, `t=${now},v1=${sign(now)}`, "whsec_other", now),
    false,
  );
  assert.equal(validWebhook(raw, "", secret, now), false);
});
test.after(() => {
  if (saved.key === undefined) delete process.env.BEZANBECARD_SECRET_KEY;
  else process.env.BEZANBECARD_SECRET_KEY = saved.key;
  if (saved.origin === undefined) delete process.env.PAYMENT_RETURN_ORIGIN;
  else process.env.PAYMENT_RETURN_ORIGIN = saved.origin;
});
