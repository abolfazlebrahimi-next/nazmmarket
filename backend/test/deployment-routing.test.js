import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import { pool } from "../db.js";
import { PANEL_ORIGINS } from "../cors.js";
const savedNode = process.env.NODE_ENV;
process.env.NODE_ENV = "production";
const nativeFetch = globalThis.fetch;
let forwarded = [];
let replyMode="json";
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith("https://nazarabadshop.ir/api/")) {
    forwarded.push({ url: String(url), init });
    if(replyMode==="failure")throw new Error("fixture failure");
    if(replyMode==="html")return new Response("<html>host error</html>",{headers:{"Content-Type":"text/html"}});
    if(replyMode==="denied")return new Response(JSON.stringify({success:false,error:{message:"fixture denied"}}),{status:403,headers:{"Content-Type":"application/json"}});
    if(replyMode==="csv")return new Response("id,phone\n1,fixture",{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=waitlist.csv"}});
    return new Response(
      JSON.stringify({
        success: true,
        data: { access_token: "php-fixture", refresh_token: "refresh-fixture" },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }
  return nativeFetch(url, init);
};
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${server.address().port}/api`;
test("all four deployment domains pass preflight; unrelated origins do not", async () => {
  for (const origin of PANEL_ORIGINS) {
    const r = await nativeFetch(`${base}/orders`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get("access-control-allow-origin"), origin);
    assert.match(
      r.headers.get("access-control-allow-headers"),
      /Authorization/,
    );
  }
  const rejected = await nativeFetch(`${base}/orders`, {
    method: "OPTIONS",
    headers: { Origin: "https://evil.example" },
  });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("access-control-allow-origin"), null);
});
test("PHP login traverses main API, with credentials scoped to fixed PHP endpoint", async () => {
  const r = await nativeFetch(`${base}/v1/admin/auth/login`, {
    method: "POST",
    headers: {
      Origin: PANEL_ORIGINS[0],
      "Content-Type": "application/json",
      Cookie: "node-session=never-forward",
    },
    body: JSON.stringify({
      username: "test-only",
      password: "test-only",
      unexpected: "not-forwarded",
    }),
  });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).data.access_token, "php-fixture");
  const call = forwarded.at(-1);
  assert.equal(call.url, "https://nazarabadshop.ir/api/v1/admin/auth/login");
  assert.deepEqual(JSON.parse(call.init.body), {
    username: "test-only",
    password: "test-only",
  });
  assert.equal(call.init.headers.Cookie, undefined);
  assert.equal(call.init.headers.Origin, undefined);
  assert.equal(call.init.redirect, "error");
});
test("PHP protected paths require their own bearer; relay cannot target arbitrary routes", async () => {
  assert.equal((await nativeFetch(`${base}/v1/admin/waitlist`)).status, 401);
  assert.equal((await nativeFetch(`${base}/v1/admin/anything`)).status, 404);
  const r = await nativeFetch(`${base}/v1/admin/waitlist?page=2`, {
    headers: { Authorization: "Bearer php-token" },
  });
  assert.equal(r.status, 200);
  assert.equal(forwarded.at(-1).init.headers.Authorization, "Bearer php-token");
  assert.equal(
    forwarded.at(-1).url,
    "https://nazarabadshop.ir/api/v1/admin/waitlist?page=2",
  );
});
test("relay preserves PHP denial/CSV and fails closed on non-API responses or outages",async()=>{
 const headers={Authorization:"Bearer php-token",Origin:PANEL_ORIGINS[0]};
 replyMode="denied";let r=await nativeFetch(`${base}/v1/admin/waitlist`,{headers});assert.equal(r.status,403);assert.equal((await r.json()).error.message,"fixture denied");
 replyMode="csv";r=await nativeFetch(`${base}/v1/admin/export`,{headers});assert.equal(r.status,200);assert.match(r.headers.get("content-disposition"),/waitlist.csv/);assert.match(r.headers.get("access-control-expose-headers"),/Content-Disposition/);assert.match(await r.text(),/id,phone/);
 for(const mode of ["html","failure"]){replyMode=mode;r=await nativeFetch(`${base}/v1/admin/waitlist`,{headers});assert.equal(r.status,502);assert.equal((await r.json()).success,false);}
 replyMode="json";
});
test.after(async () => {
  globalThis.fetch = nativeFetch;
  if (savedNode === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = savedNode;
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await pool.end();
});
