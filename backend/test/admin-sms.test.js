import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import { db, pool } from "../db.js";
import { drainSmsQueue } from "../routes/admin-sms.js";
let batches = new Map(),
  messages = [],
  calls = 0,
  job = null;
db.get = async (sql, v = []) => {
  if (sql.includes("admin_sessions"))
    return v[0] === "admin-token"
      ? {
          token: v[0],
          mfa_verified: 1,
          expires_at: new Date(Date.now() + 3600000).toISOString(),
        }
      : null;
  if (sql.includes("FROM admin_sms_batches WHERE id")) return batches.get(v[0]);
  if (sql.includes("COUNT(*)")) return { n: 0 };
  if (sql.includes("SKIP LOCKED")) {
    const j = job;
    job = null;
    return j;
  }
  throw Error(sql);
};
db.run = async (sql, v) => {
  if (sql.includes("INSERT INTO admin_sms_batches"))
    batches.set(v[0], { actor_hash: v[1], payload_hash: v[2] });
  messages.push({ sql, v });
  return { affectedRows: 1 };
};
db.all = async () => [];
db.transaction = async (fn) => fn(db);
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith("https://console.melipayamak.com")) {
    calls++;
    assert.equal(opts.redirect, "error");
    if(String(url).includes('/receive/credit/'))return new Response(JSON.stringify({amount:37414}),{status:200});
    return new Response(JSON.stringify({ recId: 12345 }), { status: 200 });
  }
  return realFetch(url, opts);
};
process.env.MELIPAYAMAK_ORDER_SMS_URL =
  "https://console.melipayamak.com/api/send/simple/fixture";
process.env.MELIPAYAMAK_ORDER_SMS_FROM = "5000";
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const send = async (body, token = "admin-token") => {
  const r = await realFetch(
    `http://127.0.0.1:${server.address().port}/api/admin/sms/send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  return { status: r.status, body: await r.json() };
};
const body = {
  text: "سلام",
  recipients: "09123456789 09123456789",
  confirm: true,
  requestId: "test-request-000001",
};
test("SMS requires an authenticated admin, explicit consent, and valid recipients", async () => {
  assert.equal((await send(body, "invalid")).status, 401);
  assert.equal((await send({ ...body, confirm: false })).status, 400);
  assert.equal((await send({ ...body, recipients: "not-phone" })).status, 400);
  assert.equal(calls, 0);
});
test("admin queue deduplicates recipients and repeated submissions without sending in request", async () => {
  assert.equal((await send(body)).status, 202);
  assert.equal(
    messages.filter((m) => m.sql.includes("INSERT INTO admin_sms_messages"))
      .length,
    1,
  );
  assert.equal((await send(body)).body.replayed, true);
  assert.equal(calls, 0);
  assert.equal((await send({ ...body, text: "متن دیگر" })).status, 409);
});
test("queue worker stores accepted not delivered and persists provider tracking id", async () => {
  job = { id: 1, recipient: "09123456789", message_text: "سلام" };
  await drainSmsQueue();
  assert.equal(calls, 1);
  const final = messages.find((m) =>
    m.sql.includes("SET status=?,provider_id=?"),
  );
  assert.equal(final.v[0], "accepted");
  assert.equal(final.v[1], "12345");
});
test("credit is queried server-side and rial is converted to toman",async()=>{
 process.env.MELIPAYAMAK_CREDIT_URL="https://console.melipayamak.com/api/receive/credit/fixture";
 const r=await realFetch(`http://127.0.0.1:${server.address().port}/api/admin/sms/credit`,{headers:{Authorization:"Bearer admin-token"}});
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.amountRial,37414);assert.equal(data.amountToman,3741.4);
 process.env.MELIPAYAMAK_CREDIT_URL="https://other.example/api/receive/credit/fixture";
 const bad=await realFetch(`http://127.0.0.1:${server.address().port}/api/admin/sms/credit`,{headers:{Authorization:"Bearer admin-token"}});assert.equal(bad.status,503);
});
test("configuration is safe to display and missing sender disables sending",async()=>{
 const get=()=>realFetch(`http://127.0.0.1:${server.address().port}/api/admin/sms`,{headers:{Authorization:"Bearer admin-token"}});
 let response=await get();let data=await response.json();assert.equal(data.configuration.sendEnabled,true);assert.equal(JSON.stringify(data).includes("/api/send/simple/fixture"),false);
 const from=process.env.MELIPAYAMAK_ORDER_SMS_FROM;delete process.env.MELIPAYAMAK_ORDER_SMS_FROM;
 response=await get();data=await response.json();assert.equal(data.configuration.sendEnabled,false);assert.match(data.configuration.message,/SMS_FROM/);
 process.env.MELIPAYAMAK_ORDER_SMS_FROM=from;
});
test.after(async () => {
  globalThis.fetch = realFetch;
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await pool.end();
});
