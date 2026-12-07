import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import { db, pool } from "../db.js";
import { hashPassword } from "../auth.js";
import { DEFAULT_ADMIN_PHONE } from "../admin-mfa.js";
const originalFetch = globalThis.fetch;
const envKeys = [
  "ADMIN_USERNAME",
  "ADMIN_PASSWORD_HASH",
  "MELIPAYAMAK_OTP_URL",
];
const originalEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));
process.env.ADMIN_USERNAME = "test-manager";
process.env.ADMIN_PASSWORD_HASH = hashPassword("test-only-strong-password");
process.env.MELIPAYAMAK_OTP_URL =
  "https://console.melipayamak.com/api/send/otp/test-only-not-real";
let security = { phone: DEFAULT_ADMIN_PHONE, last_sent_at: 0 },
  providerOk = true,
  recipient = null;
const challenges = new Map(),
  sessions = new Map();
const saved = { get: db.get, run: db.run, transaction: db.transaction };
db.get = async (sql, v = []) => {
  if (sql.includes("FROM admin_security")) return { ...security };
  if (sql.includes("FROM admin_mfa_challenges"))
    return challenges.get(v[0]) ?? null;
  if (sql.includes("FROM admin_sessions")) return sessions.get(v[0]) ?? null;
  throw new Error(`Unexpected read: ${sql}`);
};
db.run = async (sql, v = []) => {
  if (sql.includes("INSERT IGNORE INTO admin_security"))
    return { affectedRows: 0 };
  if (sql.includes("SET last_sent_at")) {
    security.last_sent_at = v[0];
    return { affectedRows: 1 };
  }
  if (sql.includes("UPDATE admin_security SET phone")) {
    security.phone = v[0];
    return { affectedRows: 1 };
  }
  if (sql.includes("INSERT INTO admin_mfa_challenges")) {
    challenges.set(v[0], {
      token_hash: v[0],
      code_hash: v[1],
      phone: v[2],
      purpose: v[3],
      session_hash: v[4],
      new_phone: v[5],
      expires_at: v[6],
      attempts: 0,
    });
    return { affectedRows: 1 };
  }
  if (sql.includes("SET attempts=attempts+1")) {
    const c = challenges.get(v[0]);
    if (c) c.attempts++;
    return { affectedRows: 1 };
  }
  if (sql.includes("DELETE FROM admin_mfa_challenges WHERE expires_at")) {
    for (const [k, c] of challenges)
      if (c.expires_at < v[0]) challenges.delete(k);
    return { affectedRows: 1 };
  }
  if (sql.includes("DELETE FROM admin_mfa_challenges WHERE token_hash")) {
    challenges.delete(v[0]);
    return { affectedRows: 1 };
  }
  if (sql === "DELETE FROM admin_mfa_challenges") {
    challenges.clear();
    return { affectedRows: 1 };
  }
  if (sql.includes("INSERT INTO admin_sessions")) {
    assert.match(sql, /mfa_verified/);
    sessions.set(v[0], { token: v[0], expires_at: v[1], mfa_verified: 1 });
    return { affectedRows: 1 };
  }
  if (sql === "DELETE FROM admin_sessions") {
    sessions.clear();
    return { affectedRows: 1 };
  }
  throw new Error(`Unexpected write: ${sql}`);
};
db.transaction = async (fn) => fn(db);
globalThis.fetch = async (input, init) => {
  if (String(input).startsWith("https://console.melipayamak.com/")) {
    recipient = JSON.parse(init.body).to;
    return new Response(
      JSON.stringify(providerOk ? { code: "001234" } : { status: "failed" }),
      {
        status: providerOk ? 200 : 502,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
  return originalFetch(input, init);
};
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const post = async (path, body, token) => {
  const response = await originalFetch(
    `http://127.0.0.1:${server.address().port}/api/admin${path}`,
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
const credentials = {
  username: "test-manager",
  password: "test-only-strong-password",
};
async function request() {
  security.last_sent_at = 0;
  return post("/login", credentials);
}
test("admin password never issues a session; correct one-time code is required and single-use", async () => {
  const wrong = await post("/login", { ...credentials, password: "wrong" });
  assert.equal(wrong.status, 401);
  assert.equal(recipient, null);
  const first = await request();
  assert.equal(first.status, 200);
  assert.equal(first.body.token, undefined);
  assert.equal(first.body.challenge.length, 64);
  assert.equal(recipient, DEFAULT_ADMIN_PHONE);
  assert.equal(sessions.size, 0);
  assert.equal(JSON.stringify(first.body).includes("001234"), false);
  assert.equal((await post("/login", credentials)).status, 429);
  assert.equal(
    (
      await post("/login/verify", {
        challenge: first.body.challenge,
        code: "000000",
      })
    ).status,
    401,
  );
  const verified = await post("/login/verify", {
    challenge: first.body.challenge,
    code: "۰۰۱۲۳۴",
  });
  assert.equal(verified.status, 200);
  assert.equal(sessions.size, 1);
  assert.equal(
    (
      await post("/login/verify", {
        challenge: first.body.challenge,
        code: "001234",
      })
    ).status,
    401,
  );
});
test("expired challenges, attempt exhaustion and provider failure fail closed", async () => {
  let first = await request();
  for (const c of challenges.values()) c.expires_at = Date.now() - 1;
  assert.equal(
    (
      await post("/login/verify", {
        challenge: first.body.challenge,
        code: "001234",
      })
    ).status,
    401,
  );
  first = await request();
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await post("/login/verify", {
          challenge: first.body.challenge,
          code: "999999",
        })
      ).status,
      401,
    );
  assert.equal(
    (
      await post("/login/verify", {
        challenge: first.body.challenge,
        code: "001234",
      })
    ).status,
    401,
  );
  providerOk = false;
  const count = sessions.size;
  assert.equal((await request()).status, 502);
  assert.equal(sessions.size, count);
  providerOk = true;
});
test("phone changes need a session, password and an old-phone code bound to the requesting session", async () => {
  const login = await request();
  const verified = await post("/login/verify", {
    challenge: login.body.challenge,
    code: "001234",
  });
  const token = verified.body.token;
  const body = { ...credentials, phone: "09120000001" };
  assert.equal((await post("/security/phone/request", body)).status, 401);
  assert.equal(
    (
      await post(
        "/security/phone/request",
        { ...body, password: "wrong" },
        token,
      )
    ).status,
    401,
  );
  security.last_sent_at = 0;
  const change = await post("/security/phone/request", body, token);
  assert.equal(change.status, 200);
  assert.equal(recipient, DEFAULT_ADMIN_PHONE);
  assert.equal(security.phone, DEFAULT_ADMIN_PHONE);
  assert.equal(
    (
      await post("/login/verify", {
        challenge: change.body.challenge,
        code: "001234",
      })
    ).status,
    401,
  );
  const other = "b".repeat(64);
  sessions.set(other, {
    token: other,
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    mfa_verified: 1,
  });
  assert.equal(
    (
      await post(
        "/security/phone/confirm",
        { challenge: change.body.challenge, code: "001234" },
        other,
      )
    ).status,
    401,
  );
  const confirmed = await post(
    "/security/phone/confirm",
    { challenge: change.body.challenge, code: "001234" },
    token,
  );
  assert.equal(confirmed.status, 200);
  assert.equal(security.phone, body.phone);
  assert.equal(sessions.size, 0);
  assert.equal(challenges.size, 0);
  const next = await request();
  assert.equal(next.status, 200);
  assert.equal(recipient, body.phone);
});
test("missing configured admin credentials cannot use the old fallback password", async () => {
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD_HASH;
  assert.equal(
    (await post("/login", { username: "admin", password: "NazAdmin@1404" }))
      .status,
    401,
  );
});
test.after(async () => {
  globalThis.fetch = originalFetch;
  Object.assign(db, saved);
  for (const k of envKeys)
    if (originalEnv[k] === undefined) delete process.env[k];
    else process.env[k] = originalEnv[k];
  server.closeAllConnections?.();
  await new Promise((r) => server.close(r));
  await pool.end();
});
