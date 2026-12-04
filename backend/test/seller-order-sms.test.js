import test from "node:test";
import assert from "node:assert/strict";
import { sellerOrderMessage, notifySellerOrder } from "../seller-order-sms.js";

const order = {
  id: "ORDER-123",
  items: JSON.stringify([
    { name: "چیپس نمکی مزمز ۶۰ گرمی", qty: 1 },
    { name: "ماست پرچرب کاله ۹۰۰ گرمی", qty: 2 },
  ]),
  total: 185000,
};

test("message contains exact item names, quantities, final total and blue heart", () => {
  assert.equal(sellerOrderMessage(order), [
    "فروشنده عزیز", "سفارش جدید دارید", "شماره سفارش: ORDER-123",
    "1 عدد چیپس نمکی مزمز ۶۰ گرمی", "2 عدد ماست پرچرب کاله ۹۰۰ گرمی",
    "مبلغ نهایی سفارش: ۱۸۵٬۰۰۰ تومان",
    "لطفاً سفارش را در پنل فروشنده تأیید کنید.", "💙",
  ].join("\n"));
  assert.equal(sellerOrderMessage({ ...order, items: JSON.parse(order.items) }), sellerOrderMessage(order));
});

test("server-only simple API delivery and isolated failures", async (t) => {
  const originalFetch = globalThis.fetch;
  const oldUrl = process.env.MELIPAYAMAK_ORDER_SMS_URL;
  const oldFrom = process.env.MELIPAYAMAK_ORDER_SMS_FROM;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (oldUrl === undefined) delete process.env.MELIPAYAMAK_ORDER_SMS_URL;
    else process.env.MELIPAYAMAK_ORDER_SMS_URL = oldUrl;
    if (oldFrom === undefined) delete process.env.MELIPAYAMAK_ORDER_SMS_FROM;
    else process.env.MELIPAYAMAK_ORDER_SMS_FROM = oldFrom;
  });
  const url = "https://console.melipayamak.com/api/send/simple/test-only-key";
  process.env.MELIPAYAMAK_ORDER_SMS_URL = url;
  process.env.MELIPAYAMAK_ORDER_SMS_FROM = "5000000";
  const db = { get: async (sql, params) => {
    assert.equal(sql, "SELECT phone FROM seller_accounts WHERE id=?");
    assert.deepEqual(params, [42]);
    return { phone: "09123456789" };
  } };
  let calls = 0;
  globalThis.fetch = async (endpoint, options) => {
    calls++;
    assert.equal(String(endpoint), url);
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal);
    assert.deepEqual(JSON.parse(options.body), {
      from: "5000000", to: "09123456789", text: sellerOrderMessage(order),
    });
    return { ok: true, json: async () => ({ recId: 3741437414, status: "" }) };
  };
  assert.equal(await notifySellerOrder(db, 42, order), true);
  assert.equal(calls, 1);
  for (const invalid of ["", "https://example.com/api/send/simple/key", "https://console.melipayamak.com/api/send/otp/key"]) {
    process.env.MELIPAYAMAK_ORDER_SMS_URL = invalid;
    assert.equal(await notifySellerOrder(db, 42, order), false);
  }
  assert.equal(calls, 1);
  process.env.MELIPAYAMAK_ORDER_SMS_URL = url;
  globalThis.fetch = async () => { throw new Error("timeout including sensitive endpoint"); };
  assert.equal(await notifySellerOrder(db, 42, order), false);
  assert.equal(await notifySellerOrder({ get: async () => { throw new Error("DB failure"); } }, 42, order), false);
  assert.equal(await notifySellerOrder({ get: async () => null }, 42, order), false);
  for (const result of [
    { ok: false, json: async () => ({ recId: 123 }) },
    { ok: true, json: async () => ({ recId: 0, status: "error" }) },
    { ok: true, json: async () => ({ status: "error" }) },
    { ok: true, json: async () => { throw new Error("not JSON"); } },
  ]) {
    globalThis.fetch = async () => result;
    assert.equal(await notifySellerOrder(db, 42, order), false);
  }
});

test("cancellation routes do not send SMS; placement still does", async () => {
  const { readFile } = await import("node:fs/promises");
  const orders = await readFile(new URL("../routes/orders.js", import.meta.url), "utf8");
  const seller = await readFile(new URL("../routes/seller.js", import.meta.url), "utf8");
  assert.match(orders, /await notifySellerOrder\(db, storeRow\.seller_id, row\)/);
  assert.doesNotMatch(orders.slice(orders.indexOf('router.patch("/orders/:id/cancel"')), /notifySellerOrder/);
  assert.doesNotMatch(seller, /notifySellerOrder/);
});
