import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import { db, pool } from "../db.js";
import { reconcilePayment } from "../routes/payments.js";
const originalFetch = globalThis.fetch;
process.env.BEZANBECARD_MODE = "test";
process.env.BEZANBECARD_SECRET_KEY = "sk_test_fixture";
process.env.PAYMENT_RETURN_ORIGIN = "https://shop.example";
let order, attempt, provider, writes, requests, contribution;
const reset = () => {
  order = {
    id: "NM-TEST-001",
    user_id: 7,
    store_id: 1,
    status: -1,
    payment: "online",
    payment_status: "unpaid",
    total: 125000,
    items: "[]",
    created_at: new Date().toISOString(),
  };
  attempt = null;
  contribution=0;
  writes = [];
  requests = [];
  provider = {
    id: "pay_Test1",
    object: "payment",
    reference: order.id,
    amount: 1250000,
    currency: "irr",
    livemode: false,
    status: "requires_payment",
    checkout_url: "https://bezanbecard.com/pay/fixture",
    expected_amount: 1250470,
  };
};
reset();
db.get = async (sql, v = []) => {
  if(sql.includes('FROM wallet_transactions'))return contribution?{amount:-contribution}:null;
  if (sql.includes("FROM sessions"))
    return v[0] === "buyer-token" ? { id: 7, phone: "09120000001" } : null;
  if (sql.includes("FROM orders"))
    return (!sql.includes("user_id=?") || Number(v[1]) === 7) &&
      v[0] === order.id
      ? { ...order }
      : null;
  if (sql.includes("FROM online_payments"))
    return attempt ? { ...attempt } : null;
  if (sql.includes("FROM stores")) return { seller_id: null };
  throw new Error(`Unexpected read ${sql}`);
};
db.run = async (sql, v = []) => {
  writes.push({ sql, v });
  if (sql.includes("INSERT INTO online_payments"))
    attempt = { order_id: v[0], amount_rial: v[1], return_url: v[2] };
  if (sql.includes("SET provider_id=?"))
    Object.assign(attempt, { provider_id: v[0], checkout_url: v[1] });
  if (sql.includes("SET settled_at=?")) attempt.settled_at = v[0];
  if (sql.includes("SET status=1,payment_status='paid'")) {
    order.status = 1;
    order.payment_status = "paid";
  }
  if (sql.includes("SET payment_status='refunded'"))
    order.payment_status = "refunded";
  return { affectedRows: 1 };
};
db.transaction = async (fn) => fn(db);
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith("https://a.bezanbecard.com/v1/")) {
    requests.push({ url: String(url), init });
    return new Response(JSON.stringify(provider), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  return originalFetch(url, init);
};
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const post = async (path, token = "buyer-token", body = {}) => {
  const response = await originalFetch(
    `http://127.0.0.1:${server.address().port}/api${path}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    },
  );
  return { status: response.status, body: await response.json() };
};
test("creation is owner-authenticated, server-priced in rial, and retries reuse the same checkout", async () => {
  assert.equal((await post(`/orders/${order.id}/payment`, null)).status, 401);
  assert.equal(
    (await post(`/orders/${order.id}/payment`, "wrong-token")).status,
    401,
  );
  const r = await post(`/orders/${order.id}/payment`, "buyer-token", {
    amount: 1,
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.checkoutUrl, provider.checkout_url);
  const request = requests[0];
  const body = JSON.parse(request.init.body);
  assert.equal(body.amount, 1250000);
  assert.equal(body.reference, order.id);
  assert.equal(
    body.return_url,
    `https://shop.example/?payment_order=${order.id}`,
  );
  assert.equal(
    request.init.headers["Idempotency-Key"],
    `naz-order-${order.id}`,
  );
  assert.equal(order.status, -1);
  assert.equal(order.payment_status, "unpaid");
  assert.equal((await post(`/orders/${order.id}/payment`)).status, 200);
  assert.equal(requests.length, 1);
});
test("callback status is never trusted; pending, partial and review do not release the order", async () => {
  for (const status of [
    "requires_payment",
    "processing",
    "partially_paid",
    "requires_review",
    "expired",
    "canceled",
  ]) {
    provider.status = status;
    const r = await post(`/orders/${order.id}/payment/verify`, "buyer-token", {
      status: "succeeded",
    });
    assert.equal(r.status, 200);
    assert.equal(order.status, -1);
    assert.equal(order.payment_status, "unpaid");
  }
});
test("wrong provider amount or mode cannot mark paid", async () => {
  provider.status = "succeeded";
  provider.amount = 1;
  assert.equal((await post(`/orders/${order.id}/payment/verify`)).status, 409);
  assert.equal(order.status, -1);
  provider.amount = 1250000;
  provider.livemode = true;
  assert.equal((await post(`/orders/${order.id}/payment/verify`)).status, 409);
  provider.livemode = false;
});
test("authoritative success activates once; repeated webhooks and browser verification cannot pay twice", async () => {
  provider.status = "succeeded";
  const r = await reconcilePayment(attempt);
  assert.equal(r.order.status, 1);
  assert.equal(r.order.paymentStatus, "paid");
  await reconcilePayment(attempt);
  assert.equal(
    writes.filter((w) => w.sql.includes("INSERT INTO order_events")).length,
    1,
  );
  assert.equal(
    writes.some((w) => w.sql.includes("wallet_transactions")),
    false,
  );
});
test("success after cancellation credits wallet once, never resurrects the cancelled order", async () => {
  reset();
  attempt = {
    order_id: order.id,
    amount_rial: 1250000,
    provider_id: provider.id,
  };
  order.status = 0;
  provider.status = "succeeded";
  await reconcilePayment(attempt);
  await reconcilePayment(attempt);
  assert.equal(order.status, 0);
  assert.equal(order.payment_status, "refunded");
  const refunds = writes.filter((w) =>
    w.sql.includes("INSERT INTO wallet_transactions"),
  );
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].v[3], 125000);
});
test('mixed checkout requests only remainder and validates it before activation',async()=>{
 reset();contribution=300000;order.total=700000;provider.amount=4000000;
 assert.equal((await post(`/orders/${order.id}/payment`)).status,200);
 assert.equal(JSON.parse(requests[0].init.body).amount,4000000);
 provider.status='succeeded';await reconcilePayment(attempt);assert.equal(order.payment_status,'paid');
});
test('late mixed external payment refunds only external remainder after wallet cancellation refund',async()=>{
 reset();contribution=300000;order.total=700000;order.status=0;provider.amount=4000000;provider.status='succeeded';
 attempt={order_id:order.id,provider_id:provider.id,amount_rial:4000000};
 await reconcilePayment(attempt);await reconcilePayment(attempt);
 const refunds=writes.filter(w=>w.sql.includes('INSERT INTO wallet_transactions'));
 assert.equal(refunds.length,1);assert.equal(refunds[0].v[3],400000);
});
test("an unsigned webhook cannot reach reconciliation", async () => {
  const before = requests.length;
  const r = await post("/payments/bezanbecard/webhook", null, {
    type: "payment.succeeded",
    data: { object: { id: provider.id } },
  });
  assert.equal(r.status, 400);
  assert.equal(requests.length, before);
});
test.after(async () => {
  globalThis.fetch = originalFetch;
  server.closeAllConnections?.();
  await new Promise((r) => server.close(r));
  await pool.end();
});
