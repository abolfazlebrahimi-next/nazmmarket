import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { consumePanelSignup } from "../panel-signup.js";
test("registration proof is phone-bound, role-bound, expiring and single-use", async () => {
  const token = "a".repeat(64),
    phone = "09120000001",
    hash = crypto.createHash("sha256").update(token).digest("hex");
  let row = { phone, purpose: "seller_signup", expires_at: Date.now() + 60000 };
  const tx = {
    get: async (sql, v) => {
      assert.match(sql, /FOR UPDATE/);
      assert.equal(v[0], hash);
      return row;
    },
    run: async (sql, v) => {
      assert.match(sql, /DELETE/);
      assert.equal(v[0], hash);
      row = null;
    },
  };
  assert.equal(await consumePanelSignup(tx, "bad", phone, "seller"), false);
  assert.equal(await consumePanelSignup(tx, token, phone, "courier"), false);
  assert.equal(
    await consumePanelSignup(tx, token, "09120000002", "seller"),
    false,
  );
  row.expires_at = Date.now() - 1;
  assert.equal(await consumePanelSignup(tx, token, phone, "seller"), false);
  row.expires_at = Date.now() + 60000;
  assert.equal(await consumePanelSignup(tx, token, phone, "seller"), true);
  assert.equal(await consumePanelSignup(tx, token, phone, "seller"), false);
});
