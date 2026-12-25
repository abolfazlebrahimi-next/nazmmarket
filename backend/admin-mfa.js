import crypto from "node:crypto";
import { verifyPassword } from "./auth.js";
export const DEFAULT_ADMIN_PHONE = "09935377426";
export const challengeHash = (value) =>
  crypto.createHash("sha256").update(String(value)).digest("hex");
export function validAdminPassword(username, password) {
  // Do not allow a publicly-known fallback password to access the admin console.
  return (
    !!process.env.ADMIN_USERNAME &&
    !!process.env.ADMIN_PASSWORD_HASH &&
    username === process.env.ADMIN_USERNAME &&
    verifyPassword(password, process.env.ADMIN_PASSWORD_HASH)
  );
}
export async function adminPhone(tx) {
  return (
    (await tx.get("SELECT phone FROM admin_security WHERE id=1"))?.phone ||
    DEFAULT_ADMIN_PHONE
  );
}
export async function requestAdminChallenge(
  db,
  purpose = "login",
  sessionToken = "",
  newPhone = "",
) {
  const id = crypto.randomBytes(32).toString("hex"),
    key = challengeHash(id),
    now = Date.now();
  // Reserve before external I/O. A concurrent request cannot send a second SMS.
  const phone = await db.transaction(async (tx) => {
    await tx.run(
      "INSERT IGNORE INTO admin_security (id,phone,last_sent_at) VALUES (1,?,0)",
      [DEFAULT_ADMIN_PHONE],
    );
    const row = await tx.get(
      "SELECT phone,last_sent_at FROM admin_security WHERE id=1 FOR UPDATE",
    );
    if (now - Number(row.last_sent_at) < 60000)
      throw Object.assign(
        new Error("برای درخواست دوباره کد یک دقیقه صبر کنید."),
        { status: 429 },
      );
    await tx.run("UPDATE admin_security SET last_sent_at=? WHERE id=1", [now]);
    return row.phone;
  });
  let endpoint;
  try {
    endpoint = new URL(process.env.MELIPAYAMAK_OTP_URL || "");
  } catch {}
  if (
    !endpoint ||
    endpoint.protocol !== "https:" ||
    endpoint.hostname !== "console.melipayamak.com" ||
    (endpoint.port && endpoint.port !== "443") ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    !/^\/api\/send\/otp\/[^/]+$/.test(endpoint.pathname)
  )
    throw Object.assign(new Error("سرویس کد تأیید مدیر پیکربندی نشده است."), {
      status: 503,
    });
  let code;
  try {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: phone }),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    const payload = await r.json().catch(() => null);
    code = String(payload?.code ?? "");
    if (!r.ok || !/^\d{4,12}$/.test(code)) throw new Error("provider rejected");
  } catch {
    throw Object.assign(
      new Error("ارسال کد تأیید انجام نشد. دوباره تلاش کنید."),
      { status: 502 },
    );
  }
  await db.run("DELETE FROM admin_mfa_challenges WHERE expires_at<?", [now]);
  await db.run(
    "INSERT INTO admin_mfa_challenges (token_hash,code_hash,phone,purpose,session_hash,new_phone,expires_at,attempts) VALUES (?,?,?,?,?,?,?,0)",
    [
      key,
      challengeHash(id + ":" + code),
      phone,
      purpose,
      sessionToken ? challengeHash(sessionToken) : "",
      newPhone,
      Date.now() + 5 * 60000,
    ],
  );
  return {
    challenge: id,
    phoneHint: phone.slice(0, 3) + "•••••" + phone.slice(-3),
    expiresIn: 300,
  };
}
export async function consumeAdminChallenge(
  tx,
  id,
  code,
  purpose = "login",
  sessionToken = "",
) {
  if (!/^[a-f0-9]{64}$/.test(String(id)) || !/^\d{4,12}$/.test(String(code)))
    return null;
  const key = challengeHash(id),
    row = await tx.get(
      "SELECT * FROM admin_mfa_challenges WHERE token_hash=? FOR UPDATE",
      [key],
    );
  if (
    !row ||
    row.purpose !== purpose ||
    row.session_hash !== (sessionToken ? challengeHash(sessionToken) : "")
  )
    return null;
  if (Number(row.expires_at) <= Date.now() || Number(row.attempts) >= 5) {
    await tx.run("DELETE FROM admin_mfa_challenges WHERE token_hash=?", [key]);
    return null;
  }
  const candidate = Buffer.from(challengeHash(id + ":" + code), "hex"),
    stored = Buffer.from(row.code_hash, "hex");
  if (
    stored.length !== candidate.length ||
    !crypto.timingSafeEqual(stored, candidate)
  ) {
    await tx.run(
      "UPDATE admin_mfa_challenges SET attempts=attempts+1 WHERE token_hash=?",
      [key],
    );
    return null;
  }
  // Changing the phone invalidates outstanding login challenges to the old phone.
  if (row.phone !== (await adminPhone(tx))) return null;
  await tx.run("DELETE FROM admin_mfa_challenges WHERE token_hash=?", [key]);
  return row;
}
