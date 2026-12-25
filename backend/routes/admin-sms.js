import { Router } from "express";
import crypto from "node:crypto";
import { db } from "../db.js";
import { normalizePhone, isValidPhone, bearerToken } from "../auth.js";
const router = Router();
const bad = (res, status, message) =>
  res.status(status).json({ error: { message } });
function endpoint(name, path) {
  const raw = process.env[name];
  let u;
  try {
    u = new URL(raw);
  } catch {}
  if (
    !u ||
    u.origin !== "https://console.melipayamak.com" ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !path.test(u.pathname)
  )
    throw Object.assign(
      new Error(
        `متغیر ${name} در env خصوصی بک‌اند خالی یا نامعتبر است؛ پس از تنظیم، سرور را ری‌استارت کنید.`,
      ),
      { status: 503 },
    );
  return u.href;
}
function sendConfig() {
  const url = endpoint(
    process.env.MELIPAYAMAK_ADMIN_SMS_URL
      ? "MELIPAYAMAK_ADMIN_SMS_URL"
      : "MELIPAYAMAK_ORDER_SMS_URL",
    /^\/api\/send\/simple\/[^/]+$/,
  );
  const from = String(
    process.env.MELIPAYAMAK_ADMIN_SMS_FROM ||
      process.env.MELIPAYAMAK_ORDER_SMS_FROM ||
      "",
  ).trim();
  if (!from)
    throw Object.assign(
      new Error(
        "خط ارسال پیامک مدیریت مشخص نشده است؛ MELIPAYAMAK_ADMIN_SMS_FROM یا MELIPAYAMAK_ORDER_SMS_FROM را در env خصوصی بک‌اند تنظیم کنید.",
      ),
      { status: 503 },
    );
  return { url, from };
}
router.get("/sms", async (_req, res) => {
  let configuration;
  try {
    sendConfig();
    configuration = {
      sendEnabled: true,
      message:
        "تنظیمات محلی ارسال کامل است؛ فعال‌بودن خط و تحویل باید از سرویس بررسی شود.",
    };
  } catch (e) {
    configuration = {
      sendEnabled: false,
      message: e.status ? e.message : "تنظیمات پیامک کامل نیست.",
    };
  }
  let creditEnabled = false;
  try {
    endpoint("MELIPAYAMAK_CREDIT_URL", /^\/api\/receive\/credit\/[^/]+$/);
    creditEnabled = true;
  } catch {}
  res.json({
    configuration: { ...configuration, creditEnabled },
    messages: await db.all(
      "SELECT id,batch_id,recipient,status,provider_id,created_at FROM admin_sms_messages ORDER BY id DESC LIMIT 200",
    ),
    otp: await db.all(
      "SELECT request_id,purpose,http_status,provider_id,status,created_at FROM otp_dispatches ORDER BY id DESC LIMIT 100",
    ),
  });
});
router.get("/sms/credit", async (_req, res) => {
  const url = endpoint(
    "MELIPAYAMAK_CREDIT_URL",
    /^\/api\/receive\/credit\/[^/]+$/,
  );
  try {
    const r = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    const p = await r.json();
    if (!r.ok || !Number.isFinite(p.amount) || p.amount < 0) throw new Error();
    res.json({ amountRial: p.amount, amountToman: p.amount / 10 });
  } catch {
    bad(
      res,
      502,
      "استعلام اعتبار انجام نشد؛ تنظیمات و وضعیت سرویس را بررسی کنید.",
    );
  }
});
router.post("/sms/send", async (req, res) => {
  const text = String(req.body?.text || "").trim(),
    key = String(req.body?.requestId || "");
  const phones = [
    ...new Set(
      String(req.body?.recipients || "")
        .split(/[\s,،;]+/)
        .filter(Boolean)
        .map(normalizePhone),
    ),
  ];
  if (
    req.body?.confirm !== true ||
    text.length < 1 ||
    text.length > 700 ||
    phones.length < 1 ||
    phones.length > 100 ||
    phones.some((p) => !isValidPhone(p)) ||
    !/^[-a-zA-Z0-9]{16,80}$/.test(key)
  )
    return bad(
      res,
      400,
      "متن حداکثر ۷۰۰ نویسه، ۱ تا ۱۰۰ شماره معتبر، شناسه درخواست و تأیید هزینه الزامی است.",
    );
  sendConfig();
  const actor = crypto
    .createHash("sha256")
    .update(bearerToken(req) || "")
    .digest("hex");
  const digest = crypto
    .createHash("sha256")
    .update(JSON.stringify({ text, phones }))
    .digest("hex");
  const created = await db.transaction(async (tx) => {
    const existing = await tx.get(
      "SELECT * FROM admin_sms_batches WHERE id=? FOR UPDATE",
      [key],
    );
    if (existing) {
      if (existing.payload_hash !== digest || existing.actor_hash !== actor)
        throw Object.assign(
          new Error("شناسه درخواست قبلاً با محتوای دیگری استفاده شده است."),
          { status: 409 },
        );
      return false;
    }
    const recent = await tx.get(
      "SELECT COUNT(*) AS n FROM admin_sms_batches WHERE created_at>?",
      [new Date(Date.now() - 60000).toISOString()],
    );
    if (Number(recent?.n) >= 3)
      throw Object.assign(
        new Error("سقف ارسال رعایت شود؛ یک دقیقه بعد تلاش کنید."),
        { status: 429 },
      );
    await tx.run(
      "INSERT INTO admin_sms_batches (id,actor_hash,payload_hash,message_text,created_at) VALUES (?,?,?,?,?)",
      [key, actor, digest, text, new Date().toISOString()],
    );
    for (const phone of phones)
      await tx.run(
        "INSERT INTO admin_sms_messages (batch_id,recipient,status,created_at) VALUES (?,?,'queued',?)",
        [key, phone, new Date().toISOString()],
      );
    return true;
  });
  if (!created) return res.json({ batchId: key, replayed: true });
  res.status(202).json({ batchId: key, queued: true });
});
let running = false;
export async function drainSmsQueue() {
  if (running) return;
  running = true;
  try {
    const { url, from } = sendConfig();
    for (let n = 0; n < 20; n++) {
      const job = await db.transaction(async (tx) => {
        const row = await tx.get(
          "SELECT m.*,b.message_text FROM admin_sms_messages m JOIN admin_sms_batches b ON b.id=m.batch_id WHERE m.status='queued' ORDER BY m.id LIMIT 1 FOR UPDATE SKIP LOCKED",
        );
        if (!row) return null;
        await tx.run(
          "UPDATE admin_sms_messages SET status='sending',started_at=? WHERE id=?",
          [new Date().toISOString(), row.id],
        );
        return row;
      });
      if (!job) break;
      let status = "unknown",
        providerId = null;
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            from,
            to: job.recipient,
            text: job.message_text,
          }),
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        });
        const p = await r.json();
        if (r.ok && /^\d+$/.test(String(p.recId)) && Number(p.recId) > 0) {
          status = "accepted";
          providerId = String(p.recId);
        } else status = "rejected";
      } catch {}
      await db.run(
        "UPDATE admin_sms_messages SET status=?,provider_id=? WHERE id=?",
        [status, providerId, job.id],
      );
    }
    // A crashed/terminated send cannot safely be retried automatically.
    await db.run(
      "UPDATE admin_sms_messages SET status='unknown' WHERE status='sending' AND started_at<?",
      [new Date(Date.now() - 5 * 60000).toISOString()],
    );
  } catch {
    console.warn("[admin:sms] queue processing unavailable");
  } finally {
    running = false;
  }
}
export default router;
