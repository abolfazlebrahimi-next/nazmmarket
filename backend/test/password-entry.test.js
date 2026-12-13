import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import app from "../app.js";
import { db, pool } from "../db.js";
import { hashPassword } from "../auth.js";
import { consumePanelSignup } from "../panel-signup.js";
const accounts = new Map(),
  challenges = new Map(),
  writes = [];
const old = {
  id: 7,
  phone: "09123456789",
  password_hash: hashPassword("existing-password"),
  active: 1,
  created_at: "2020-01-01",
  wallet: 0,
};
for (const table of ["users", "seller_accounts", "courier_accounts"])
  accounts.set(`${table}:${old.phone}`, { ...old });
let next = 10;
db.get = async (sql, v = []) => {
  if (sql.includes("auth_otp_challenges")) return challenges.get(v[0]);
  if (sql.includes("FROM users WHERE id"))
    return [...accounts.values()].find((a) => a.id === v[0]);
  const table = ["users", "seller_accounts", "courier_accounts"].find((t) =>
    sql.includes(`FROM ${t} WHERE phone`),
  );
  if (table) return accounts.get(`${table}:${v[0]}`) || null;
  throw Error(sql);
};
db.all = async () => [];
db.run = async (sql, v = []) => {
  writes.push({ sql, v });
  if (sql.includes("INSERT INTO users")) {
    const row = {
      id: next++,
      phone: v[0],
      password_hash: v[1],
      first_name: v[2],
      last_name: v[3],
      created_at: v[4],
      wallet: 0,
    };
    accounts.set(`users:${v[0]}`, row);
    return { insertId: row.id };
  }
  if (sql.includes("INSERT INTO auth_otp_challenges"))
    challenges.set(v[0], { phone: v[1], purpose: v[2], expires_at: v[3] });
  if (sql.includes("DELETE FROM auth_otp_challenges")) challenges.delete(v[0]);
  return { affectedRows: 1 };
};
db.transaction = async (fn) => fn(db);
const realFetch = globalThis.fetch;
let providerCalls = 0;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith("http://127.0.0.1:")) {
    providerCalls++;
    throw Error("No provider call allowed");
  }
  return realFetch(url, init);
};
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const post = async (body) => {
  const r = await realFetch(
    `http://127.0.0.1:${server.address().port}/api/auth/password-entry`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  return { status: r.status, body: await r.json() };
};
test("new customer can create and enter without OTP; cannot replace existing password", async () => {
  const phone = "09123456780";
  assert.equal((await post({ phone, password: "short" })).status, 400);
  const r = await post({ phone, password: "new-strong-password" });
  assert.equal(r.status, 200);
  assert.equal(r.body.token.length, 64);
  assert.equal(r.body.user.phone, phone);
  assert.equal(
    (await post({ phone, password: "attacker-password" })).status,
    401,
  );
  assert.equal(
    (await post({ phone, password: "new-strong-password" })).status,
    200,
  );
  assert.equal(
    writes.filter((w) => w.sql.includes("INSERT INTO users")).length,
    1,
  );
});
test("existing role accounts require their own password and disabled sellers cannot enter", async () => {
  for (const role of ["seller", "courier"]) {
    assert.equal(
      (await post({ phone: old.phone, password: "wrong", role })).status,
      401,
    );
    const r = await post({
      phone: old.phone,
      password: "existing-password",
      role,
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.token.length, 64);
  }
  accounts.get(`seller_accounts:${old.phone}`).active = 0;
  assert.equal(
    (
      await post({
        phone: old.phone,
        password: "existing-password",
        role: "seller",
      })
    ).status,
    401,
  );
});
test("new operational accounts complete signup without SMS but do not receive approval/session before required details", async () => {
  for (const role of ["seller", "courier"]) {
    const phone = "09123456781";
    const r = await post({ phone, password: "new-strong-password", role });
    assert.equal(r.status, 200);
    assert.equal(r.body.needsRegistration, true);
    assert.equal(r.body.phoneVerified, false);
    assert.equal(r.body.token, undefined);
    const hash = crypto
      .createHash("sha256")
      .update(r.body.signupToken)
      .digest("hex");
    assert.equal(challenges.get(hash).purpose, `${role}_password_signup`);
    assert.equal(
      await consumePanelSignup(
        db,
        r.body.signupToken,
        phone,
        role === "seller" ? "courier" : "seller",
      ),
      false,
    );
    assert.equal(
      await consumePanelSignup(db, r.body.signupToken, phone, role),
      true,
    );
    assert.equal(
      await consumePanelSignup(db, r.body.signupToken, phone, role),
      false,
    );
  }
  assert.equal(providerCalls, 0);
});
test.after(async () => {
  globalThis.fetch = realFetch;
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await pool.end();
});
