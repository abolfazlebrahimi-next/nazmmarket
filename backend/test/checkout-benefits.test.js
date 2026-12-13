import test from "node:test";
import assert from "node:assert/strict";
import { checkoutBenefits } from "../checkout-benefits.js";
import { walletMovement, pool } from "../db.js";
test("first purchase of 200,000: no shipping or customer commission, courier keeps full fare", () => {
  const r = checkoutBenefits({
    goods: 200000,
    quotedDelivery: 50000,
    hasPriorOrder: false,
    registeredAt: "2020-01-01",
  });
  assert.equal(r.delivery, 0);
  assert.equal(r.customerFee.amount, 0);
  assert.equal(r.courierGross, 50000);
  assert.equal(200000 + r.delivery + r.customerFee.amount, 200000);
});
test("later purchase charges shipping and respects customer registration grace", () => {
  const r = checkoutBenefits({
    goods: 200000,
    quotedDelivery: 50000,
    hasPriorOrder: true,
    registeredAt: "2020-01-01",
  });
  assert.equal(r.delivery, 50000);
  assert.equal(r.customerFee.amount, 10000);
  assert.equal(r.firstPurchaseFree, false);
  const fresh = checkoutBenefits({
    goods: 200000,
    quotedDelivery: 50000,
    hasPriorOrder: true,
    registeredAt: new Date().toISOString(),
  });
  assert.equal(fresh.customerFee.amount, 0);
});
test("200,000 cancelled paid order credits wallet once, duplicate refund cannot mint money", async () => {
  const seen = new Set();
  let balance = 0;
  const tx = {
    run: async (sql, args) => {
      if (sql.includes("INSERT INTO wallet_transactions")) {
        const key = `${args[1]}:${args[2]}`;
        if (seen.has(key))
          throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
        seen.add(key);
      }
      if (sql.includes("UPDATE users SET wallet")) balance += args[0];
      return { affectedRows: 1 };
    },
  };
  const movement = {
    userId: 1,
    orderId: "O-REFUND",
    kind: "cancel_refund",
    amount: 200000,
  };
  assert.equal(await walletMovement(tx, movement), true);
  assert.equal(await walletMovement(tx, movement), false);
  assert.equal(balance, 200000);
});
test.after(() => pool.end());
