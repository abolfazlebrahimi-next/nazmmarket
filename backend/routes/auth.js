import {unbindNotificationSession} from "../notifications-service.js";
import { Router } from "express";
import crypto from "node:crypto";
import { db, mapAddress, mapUser } from "../db.js";
import { bearerToken, createSession, hashPassword, isValidPhone, loginThrottle, normalizePhone, requireAuth, verifyPassword } from "../auth.js";
const router = Router();
const bad = (res, status, code, message) => res.status(status).json({ error: { code, message } });
const sanitizeName = (v) => String(v ?? "").trim().slice(0, 40);
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_CHALLENGE_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_REQUEST_WINDOW_MS = 15 * 60 * 1000;
const OTP_REQUEST_MAX = 5;
const OTP_PURPOSE_LOGIN = "login";
const OTP_PURPOSE_PASSWORD_RESET = "password_reset";
const OTP_PURPOSE_SIGNUP = "signup";
const otpRequestAttempts = new Map();
const otpSendingPhones = new Set();
const genericOtpMessage = "اگر شماره معتبر باشد، کد پیامکی ارسال می‌شود.";

// Failed attempts must be visible alongside accepted attempts in the admin
// SMS diagnostics, without persisting a phone number or an OTP value.
async function recordOtpFailure(requestId,purpose,httpStatus,status){
  try{await db.run("INSERT INTO otp_dispatches (request_id,purpose,http_status,provider_id,status,created_at) VALUES (?,?,?,?,?,?)",[requestId,purpose,httpStatus,null,status,new Date().toISOString()]);}
  catch{console.warn("[auth:otp] dispatch audit unavailable",{requestId});}
}
function otpFailure(res,status,code,message,requestId){
  return res.status(status).json({error:{code,message,requestId}});
}

function otpRequestThrottle(req, res, next) {
  const now = Date.now();
  const phone = normalizePhone(req.body?.phone ?? "");
  if (otpRequestAttempts.size > 1000) {
    for (const [entryKey, entry] of otpRequestAttempts)
      if (now - entry.startedAt >= OTP_REQUEST_WINDOW_MS) otpRequestAttempts.delete(entryKey);
  }
  const limits = [
    { key: `ip:${req.ip ?? "unknown"}`, max: 20 },
    { key: `phone:${phone}`, max: OTP_REQUEST_MAX },
  ];
  for (const limit of limits) {
    const entry = otpRequestAttempts.get(limit.key);
    if (entry && now - entry.startedAt < OTP_REQUEST_WINDOW_MS && entry.count >= limit.max)
      return bad(res, 429, "otp_rate_limited", "درخواست‌های کد ورود زیاد است؛ کمی بعد دوباره تلاش کنید.");
  }
  for (const limit of limits) {
    const entry = otpRequestAttempts.get(limit.key);
    if (!entry || now - entry.startedAt >= OTP_REQUEST_WINDOW_MS)
      otpRequestAttempts.set(limit.key, { startedAt: now, count: 1 });
    else entry.count += 1;
  }
  next();
}

function melipayamakOtpUrl() {
  const configured = process.env.MELIPAYAMAK_OTP_URL?.trim();
  if (!configured) return null;
  try {
    const url = new URL(configured);
    const path = url.pathname.split("/").filter(Boolean);
    if (url.protocol !== "https:" || url.hostname !== "console.melipayamak.com" ||
        (url.port && url.port !== "443") || url.username || url.password || url.search || url.hash ||
        path.length !== 4 || path[0] !== "api" || path[1] !== "send" ||
        path[2] !== "otp" || !path[3])
      return null;
    return url;
  } catch {
    return null;
  }
}

function otpHashConfigured() {
  return typeof process.env.AUTH_OTP_HASH_KEY === "string" &&
    process.env.AUTH_OTP_HASH_KEY.trim().length >= 32;
}

function hashOtp(code, salt) {
  return crypto.createHmac("sha256", process.env.AUTH_OTP_HASH_KEY.trim())
    .update(`${salt}:${code}`)
    .digest("hex");
}

function hashChallengeToken(token) {
  return hashOtp(token, "auth-otp-challenge");
}

function splitDisplayName(value) {
  const parts = sanitizeName(value).split(/\s+/).filter(Boolean);
  return { firstName: parts.shift() ?? "", lastName: parts.join(" ").slice(0, 40) };
}

function otpMatches(code, otpRow) {
  const stored = Buffer.from(String(otpRow.code_hash ?? ""), "hex");
  const candidate = Buffer.from(hashOtp(code, String(otpRow.salt ?? "")), "hex");
  return stored.length === candidate.length && stored.length === 32 && crypto.timingSafeEqual(stored, candidate);
}

function isOtpCode(code) {
  return code.length >= 4 && code.length <= 12 &&
    [...code].every((digit) => digit >= "0" && digit <= "9");
}

async function consumeOtp(tx, phone, code, purpose) {
  const otp = await tx.get(
    "SELECT phone, code_hash, salt, expires_at, attempts, purpose FROM auth_otps WHERE phone = ? FOR UPDATE",
    [phone],
  );
  if (!otp || otp.purpose !== purpose) return false;
  if (Number(otp.expires_at) <= Date.now() || Number(otp.attempts) >= OTP_MAX_ATTEMPTS) {
    await tx.run("DELETE FROM auth_otps WHERE phone = ?", [phone]);
    return false;
  }
  if (!otpMatches(code, otp)) {
    if (Number(otp.attempts) + 1 >= OTP_MAX_ATTEMPTS)
      await tx.run("DELETE FROM auth_otps WHERE phone = ?", [phone]);
    else
      await tx.run("UPDATE auth_otps SET attempts = attempts + 1 WHERE phone = ?", [phone]);
    return false;
  }
  await tx.run("DELETE FROM auth_otps WHERE phone = ?", [phone]);
  return true;
}

function providerOtpCode(payload) {
  const value = payload?.code;
  if (typeof value === "string") return value.trim();
  // Some JSON APIs serialize numeric codes as numbers. Accept safe integers;
  // string responses remain important for codes that begin with zero.
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
    return String(value);
  return "";
}

function safeOtpErrorDetails(error) {
  const rawCode = error?.cause?.code ?? error?.code;
  const errorCode = typeof rawCode === "string" && /^[A-Z0-9_]{1,40}$/.test(rawCode)
    ? rawCode
    : undefined;
  const rawName = typeof error?.name === "string" ? error.name : "Error";
  const errorName = /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(rawName) ? rawName : "Error";
  return { errorName, ...(errorCode ? { errorCode } : {}) };
}

function safeProviderStatus(status, endpoint, phone, code) {
  if (typeof status !== "string") return undefined;
  let safe = status.replace(/[\u0000-\u001f\u007f]/g, " ");
  const pathToken = endpoint.pathname.split("/").filter(Boolean).at(-1) ?? "";
  const sensitiveValues = [phone, code, pathToken];
  try {
    sensitiveValues.push(decodeURIComponent(pathToken));
  } catch {
    // Keep the encoded token candidate only.
  }
  for (const value of sensitiveValues)
    if (typeof value === "string" && value.length >= 4)
      safe = safe.replaceAll(value, "[redacted]");
  return safe.replace(/[0-9۰-۹٠-٩]{4,12}/g, "[number]").trim().slice(0, 240);
}

router.post("/register", (_req, res) =>
  bad(res, 410, "otp_verification_required", "برای ساخت حساب، ابتدا شماره موبایل را با کد پیامکی تأیید کنید."),
);

// Phone-first UI routing: no session, personal information or signup proof is issued.
const discoveryAttempts = new Map();
router.post("/entry-method", (req,res,next)=>{
  const now=Date.now(),key=req.ip||"unknown",windowMs=15*60000;
  for(const [ip,row] of discoveryAttempts)if(now-row.at>=windowMs)discoveryAttempts.delete(ip);
  const row=discoveryAttempts.get(key)||{at:now,count:0};
  if(row.count>=40)return bad(res,429,"too_many_attempts","تعداد بررسی شماره زیاد است؛ کمی بعد دوباره تلاش کنید.");
  row.count++;discoveryAttempts.set(key,row);next();
}, async(req,res)=>{
  res.set("Cache-Control","no-store");
  const phone=normalizePhone(req.body?.phone),role=req.body?.role??"customer";
  const table={customer:"users",seller:"seller_accounts",courier:"courier_accounts"}[role];
  if(!isValidPhone(phone)||!Object.hasOwn({customer:1,seller:1,courier:1},role))return bad(res,400,"invalid_request","شماره موبایل و نوع حساب معتبر وارد کنید.");
  const account=await db.get(`SELECT id FROM ${table} WHERE phone=?`,[phone]);
  res.json({method:account?"password":"otp"});
});
router.post("/otp/request", otpRequestThrottle, async (req, res) => {
  const phone = normalizePhone(req.body?.phone ?? "");
  const role = req.body?.role;
  if (role !== undefined && !["seller", "courier"].includes(role))
    return bad(res, 400, "invalid_otp_role", "نوع حساب معتبر نیست.");
  const purpose = role ? `${role}_login` : req.body?.purpose ?? OTP_PURPOSE_LOGIN;
  if (!isValidPhone(phone))
    return bad(res, 400, "invalid_phone", "شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.");
  if (![OTP_PURPOSE_LOGIN, OTP_PURPOSE_PASSWORD_RESET, "seller_login", "courier_login"].includes(purpose))
    return bad(res, 400, "invalid_otp_purpose", "نوع درخواست کد معتبر نیست.");
  const endpoint = melipayamakOtpUrl();
  if (!endpoint || !otpHashConfigured())
    return bad(res, 503, "otp_unavailable", "ورود پیامکی هنوز روی سرور پیکربندی نشده است.");

  const now = Date.now();
  await db.run("DELETE FROM auth_otps WHERE expires_at < ?", [now]);
  await db.run("DELETE FROM auth_otp_challenges WHERE expires_at < ?", [now]);
  if (purpose === OTP_PURPOSE_PASSWORD_RESET) {
    const user = await db.get("SELECT id FROM users WHERE phone = ?", [phone]);
    if (!user) {
      console.info("[auth:otp] request not sent", { reason: "customer_not_found", purpose });
      return res.json({ ok: true, message: genericOtpMessage });
    }
  }

  const previous = await db.get("SELECT sent_at, purpose FROM auth_otps WHERE phone = ?", [phone]);
  if (previous && previous.purpose === purpose && now - Number(previous.sent_at) < OTP_RESEND_MS) {
    console.info("[auth:otp] request not sent", {
      reason: "resend_cooldown",
      purpose,
      remainingSeconds: Math.ceil((OTP_RESEND_MS - (now - Number(previous.sent_at))) / 1000),
    });
    return res.json({ ok: true, message: genericOtpMessage });
  }
  if (otpSendingPhones.has(phone)) {
    console.info("[auth:otp] request not sent", { reason: "send_already_in_progress", purpose });
    return res.json({ ok: true, message: genericOtpMessage });
  }

  otpSendingPhones.add(phone);
  let stage = "provider_request";
  const requestId = crypto.randomUUID(), startedAt = Date.now();
  try {
    const providerResponse = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ to: phone }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const providerPayload = await providerResponse.json().catch(() => null);
    const code = providerOtpCode(providerPayload);
    // MeliPayamak's sample includes a `status` field, but its accepted values
    // are not documented here. Trust the HTTP response and returned code only.
    if (!providerResponse.ok || !isOtpCode(code)) {
      const rawCode = providerPayload && typeof providerPayload === "object"
        ? providerPayload.code
        : undefined;
      const rawStatus = providerPayload && typeof providerPayload === "object"
        ? providerPayload.status
        : undefined;
      console.warn("[auth:otp] provider response rejected", {
        requestId, elapsedMs: Date.now() - startedAt, deliveryConfirmed: false,
        httpStatus: providerResponse.status,
        contentType: providerResponse.headers.get("content-type")?.split(";")[0] ?? "unknown",
        codeType: rawCode === undefined ? "missing" : rawCode === null ? "null" : typeof rawCode,
        codeLength: code.length,
        statusType: rawStatus === undefined ? "missing" : rawStatus === null ? "null" : typeof rawStatus,
        statusPreview: safeProviderStatus(rawStatus, endpoint, phone, code),
      });
      await recordOtpFailure(requestId,purpose,providerResponse.status,providerResponse.ok?"invalid_response":"rejected");
      return otpFailure(res, 502, "otp_send_failed", "سرویس پیامک ارسال کد را تأیید نکرد؛ کمی بعد دوباره تلاش کنید.",requestId);
    }

    stage = "otp_storage";
    const salt = crypto.randomBytes(16).toString("hex");
    const sentAt = Date.now();
    await db.run(
      `INSERT INTO auth_otps (phone, code_hash, salt, expires_at, sent_at, attempts, purpose)
       VALUES (?, ?, ?, ?, ?, 0, ?)
       ON DUPLICATE KEY UPDATE code_hash=VALUES(code_hash),salt=VALUES(salt),expires_at=VALUES(expires_at),sent_at=VALUES(sent_at),attempts=0,purpose=VALUES(purpose)`,
      [phone, hashOtp(code, salt), salt, sentAt + OTP_TTL_MS, sentAt, purpose],
    );
    const rawCode = providerPayload && typeof providerPayload === "object"
      ? providerPayload.code
      : undefined;
    const rawStatus = providerPayload && typeof providerPayload === "object"
      ? providerPayload.status
      : undefined;
    const receipt=String(providerPayload?.recId ?? providerPayload?.messageId ?? "");
    const providerId=/^[a-zA-Z0-9_-]{1,80}$/.test(receipt)?receipt:null;
    try{await db.run("INSERT INTO otp_dispatches (request_id,purpose,http_status,provider_id,status,created_at) VALUES (?,?,?,?,?,?)",[requestId,purpose,providerResponse.status,providerId,"accepted",new Date().toISOString()]);}catch{console.warn("[auth:otp] dispatch audit unavailable",{requestId});}
    console.info("[auth:otp] provider accepted OTP", {
      requestId, elapsedMs: Date.now() - startedAt, deliveryConfirmed: false,
      httpStatus: providerResponse.status,
      purpose,
      providerId,
      codeType: rawCode === undefined ? "missing" : rawCode === null ? "null" : typeof rawCode,
      codeLength: code.length,
      statusPreview: safeProviderStatus(rawStatus, endpoint, phone, code),
    });
    return res.json({ ok: true, message: genericOtpMessage });
  } catch (error) {
    console.warn("[auth:otp] request failed", { requestId, elapsedMs: Date.now() - startedAt, stage, ...safeOtpErrorDetails(error) });
    await recordOtpFailure(requestId,purpose,0,stage === "otp_storage"?"storage_failed":"connection_failed");
    if (stage === "otp_storage")
      return otpFailure(res, 500, "otp_store_failed", "ثبت کد ورود انجام نشد؛ کمی بعد دوباره تلاش کنید.",requestId);
    return otpFailure(res, 502, "otp_send_failed", "ارتباط با سرویس پیامک انجام نشد؛ کمی بعد دوباره تلاش کنید.",requestId);
  } finally {
    otpSendingPhones.delete(phone);
  }
});

// Role-specific consumption cannot mint customer/admin sessions. New numbers
// receive only a short-lived role-bound registration challenge.
router.post("/otp/panel/verify", loginThrottle, async (req, res) => {
  if (!otpHashConfigured()) return bad(res, 503, "otp_unavailable", "ورود پیامکی پیکربندی نشده است.");
  const role = req.body?.role;
  if (!["seller", "courier"].includes(role)) return bad(res, 400, "invalid_otp_role", "نوع حساب معتبر نیست.");
  const phone = normalizePhone(req.body?.phone ?? ""), code = normalizePhone(req.body?.code ?? "");
  if (!isValidPhone(phone) || !isOtpCode(code)) return bad(res, 400, "invalid_otp", "شماره یا کد معتبر نیست.");
  const result = await db.transaction(async (tx) => {
    if (!await consumeOtp(tx, phone, code, `${role}_login`)) return null;
    const sellerRole = role === "seller";
    const account = await tx.get(sellerRole
      ? "SELECT id,active FROM seller_accounts WHERE phone = ? FOR UPDATE"
      : "SELECT id FROM courier_accounts WHERE phone = ? FOR UPDATE", [phone]);
    if (!account) {
      const signupToken=crypto.randomBytes(32).toString("hex"),now=Date.now();
      await tx.run("DELETE FROM auth_otp_challenges WHERE phone = ? AND purpose = ?",[phone,`${role}_signup`]);
      await tx.run("INSERT INTO auth_otp_challenges (token_hash, phone, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",[crypto.createHash("sha256").update(signupToken).digest("hex"),phone,`${role}_signup`,now+OTP_CHALLENGE_TTL_MS,now]);
      return {needsRegistration:true,signupToken};
    }
    if (sellerRole && !account.active) return null;
    const token = crypto.randomBytes(32).toString("hex");
    await tx.run(sellerRole
      ? "INSERT INTO seller_sessions (token,seller_id,created_at) VALUES (?,?,?)"
      : "INSERT INTO courier_sessions (token,courier_id,created_at) VALUES (?,?,?)", [token, account.id, new Date().toISOString()]);
    return {token};
  });
  if (!result) return bad(res, 401, "invalid_otp", "کد ورود نادرست یا منقضی شده است.");
  res.json(result);
});

router.post("/otp/verify", loginThrottle, async (req, res) => {
  if (!otpHashConfigured())
    return bad(res, 503, "otp_unavailable", "ورود پیامکی هنوز روی سرور پیکربندی نشده است.");
  const phone = normalizePhone(req.body?.phone ?? "");
  const code = normalizePhone(req.body?.code ?? "");
  if (!isValidPhone(phone) || !isOtpCode(code))
    return bad(res, 400, "invalid_otp", "شماره موبایل یا کد یکبارمصرف معتبر نیست.");

  const result = await db.transaction(async (tx) => {
    if (!await consumeOtp(tx, phone, code, OTP_PURPOSE_LOGIN)) return null;
    const user = await tx.get("SELECT * FROM users WHERE phone = ?", [phone]);
    if (!user) {
      const signupToken = crypto.randomBytes(32).toString("hex");
      const createdAt = Date.now();
      await tx.run(
        "DELETE FROM auth_otp_challenges WHERE phone = ? AND purpose = ?",
        [phone, OTP_PURPOSE_SIGNUP],
      );
      await tx.run(
        `INSERT INTO auth_otp_challenges (token_hash, phone, purpose, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [hashChallengeToken(signupToken), phone, OTP_PURPOSE_SIGNUP, createdAt + OTP_CHALLENGE_TTL_MS, createdAt],
      );
      return { needsRegistration: true, signupToken };
    }

    const addresses = (await tx.all(
      "SELECT * FROM addresses WHERE user_id = ? ORDER BY id ASC",
      [user.id],
    )).map(mapAddress);
    const token = crypto.randomBytes(32).toString("hex");
    await tx.run(
      "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
      [token, user.id, new Date().toISOString()],
    );
    await tx.run("UPDATE users SET last_login_at=?,last_seen_at=? WHERE id=?", [new Date().toISOString(),new Date().toISOString(),user.id]);
    return { token, user: mapUser(user), addresses };
  });

  if (!result)
    return bad(res, 401, "invalid_otp", "کد یکبارمصرف نادرست یا منقضی شده است؛ کد تازه بگیرید.");
  res.json(result);
});

router.post("/otp/register", async (req, res) => {
  if (!otpHashConfigured())
    return bad(res, 503, "otp_unavailable", "ثبت‌نام پیامکی هنوز روی سرور پیکربندی نشده است.");
  const signupToken = String(req.body?.signupToken ?? "").trim().toLowerCase();
  const displayName = sanitizeName(req.body?.name ?? "");
  const password = String(req.body?.password ?? "");
  if (!/^[a-f0-9]{64}$/.test(signupToken))
    return bad(res, 400, "invalid_signup_challenge", "تأیید شماره منقضی شده است؛ کد تازه بگیرید.");
  if (displayName.length < 2)
    return bad(res, 400, "invalid_name", "نام نمایشی را وارد کنید.");
  if (password.length < 6 || password.length > 256)
    return bad(res, 400, "weak_password", "رمز عبور باید بین ۶ تا ۲۵۶ نویسه باشد.");

  let result;
  try {
    result = await db.transaction(async (tx) => {
      const tokenHash = hashChallengeToken(signupToken);
      const challenge = await tx.get(
        "SELECT phone, purpose, expires_at FROM auth_otp_challenges WHERE token_hash = ? FOR UPDATE",
        [tokenHash],
      );
      if (!challenge || challenge.purpose !== OTP_PURPOSE_SIGNUP) return null;
      if (Number(challenge.expires_at) <= Date.now()) {
        await tx.run("DELETE FROM auth_otp_challenges WHERE token_hash = ?", [tokenHash]);
        return null;
      }
      const existing = await tx.get("SELECT id FROM users WHERE phone = ? FOR UPDATE", [challenge.phone]);
      if (existing) {
        await tx.run("DELETE FROM auth_otp_challenges WHERE token_hash = ?", [tokenHash]);
        return { phoneTaken: true };
      }

      const { firstName, lastName } = splitDisplayName(displayName);
      const createdAt = new Date().toISOString();
      const info = await tx.run(
        "INSERT INTO users (phone, password_hash, first_name, last_name, created_at) VALUES (?, ?, ?, ?, ?)",
        [challenge.phone, hashPassword(password), firstName, lastName, createdAt],
      );
      const user = await tx.get("SELECT * FROM users WHERE id = ?", [info.insertId]);
      const token = crypto.randomBytes(32).toString("hex");
      await tx.run(
        "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
        [token, user.id, createdAt],
      );
      await tx.run("DELETE FROM auth_otp_challenges WHERE token_hash = ?", [tokenHash]);
      await tx.run("UPDATE users SET last_login_at=?,last_seen_at=? WHERE id=?", [createdAt,createdAt,user.id]);
      return { token, user: mapUser(user), addresses: [] };
    });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY")
      return bad(res, 409, "phone_taken", "این شماره قبلاً ثبت‌نام کرده است؛ وارد شوید.");
    throw error;
  }

  if (!result)
    return bad(res, 401, "invalid_signup_challenge", "تأیید شماره منقضی شده است؛ کد تازه بگیرید.");
  if (result.phoneTaken)
    return bad(res, 409, "phone_taken", "این شماره قبلاً ثبت‌نام کرده است؛ وارد شوید.");
  res.status(201).json(result);
});

router.post("/otp/verify-reset", loginThrottle, async (req, res) => {
  if (!otpHashConfigured())
    return bad(res, 503, "otp_unavailable", "بازیابی رمز عبور هنوز روی سرور پیکربندی نشده است.");
  const phone = normalizePhone(req.body?.phone ?? "");
  const code = normalizePhone(req.body?.code ?? "");
  if (!isValidPhone(phone) || !isOtpCode(code))
    return bad(res, 400, "invalid_otp", "شماره موبایل یا کد یکبارمصرف معتبر نیست.");

  const result = await db.transaction(async (tx) => {
    if (!await consumeOtp(tx, phone, code, OTP_PURPOSE_PASSWORD_RESET)) return null;
    const user = await tx.get("SELECT id FROM users WHERE phone = ?", [phone]);
    if (!user) return null;
    const resetToken = crypto.randomBytes(32).toString("hex");
    const createdAt = Date.now();
    await tx.run(
      "DELETE FROM auth_otp_challenges WHERE phone = ? AND purpose = ?",
      [phone, OTP_PURPOSE_PASSWORD_RESET],
    );
    await tx.run(
      `INSERT INTO auth_otp_challenges (token_hash, phone, purpose, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [hashChallengeToken(resetToken), phone, OTP_PURPOSE_PASSWORD_RESET, createdAt + OTP_CHALLENGE_TTL_MS, createdAt],
    );
    return { resetToken };
  });

  if (!result)
    return bad(res, 401, "invalid_otp", "کد بازیابی نادرست یا منقضی شده است؛ کد تازه بگیرید.");
  res.json(result);
});

router.post("/otp/reset-password", async (req, res) => {
  if (!otpHashConfigured())
    return bad(res, 503, "otp_unavailable", "بازیابی رمز عبور هنوز روی سرور پیکربندی نشده است.");
  const resetToken = String(req.body?.resetToken ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!/^[a-f0-9]{64}$/.test(resetToken))
    return bad(res, 400, "invalid_reset_challenge", "تأیید شماره منقضی شده است؛ دوباره تلاش کنید.");
  if (password.length < 6 || password.length > 256)
    return bad(res, 400, "weak_password", "رمز عبور باید بین ۶ تا ۲۵۶ نویسه باشد.");

  const result = await db.transaction(async (tx) => {
    const tokenHash = hashChallengeToken(resetToken);
    const challenge = await tx.get(
      "SELECT phone, purpose, expires_at FROM auth_otp_challenges WHERE token_hash = ? FOR UPDATE",
      [tokenHash],
    );
    if (!challenge || challenge.purpose !== OTP_PURPOSE_PASSWORD_RESET) return null;
    if (Number(challenge.expires_at) <= Date.now()) {
      await tx.run("DELETE FROM auth_otp_challenges WHERE token_hash = ?", [tokenHash]);
      return null;
    }
    const user = await tx.get("SELECT * FROM users WHERE phone = ?", [challenge.phone]);
    if (!user) {
      await tx.run("DELETE FROM auth_otp_challenges WHERE token_hash = ?", [tokenHash]);
      return null;
    }
    await tx.run("UPDATE users SET password_hash = ? WHERE id = ?", [hashPassword(password), user.id]);
    await tx.run("DELETE FROM sessions WHERE user_id = ?", [user.id]);
    const token = crypto.randomBytes(32).toString("hex");
    await tx.run(
      "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
      [token, user.id, new Date().toISOString()],
    );
    const addresses = (await tx.all(
      "SELECT * FROM addresses WHERE user_id = ? ORDER BY id ASC",
      [user.id],
    )).map(mapAddress);
    await tx.run("DELETE FROM auth_otp_challenges WHERE token_hash = ?", [tokenHash]);
    const refreshedUser = await tx.get("SELECT * FROM users WHERE id = ?", [user.id]);
    return { token, user: mapUser(refreshedUser), addresses };
  });

  if (!result)
    return bad(res, 401, "invalid_reset_challenge", "تأیید شماره منقضی شده است؛ دوباره تلاش کنید.");
  res.json(result);
});

router.post("/login", loginThrottle, async (req, res) => {
  const phone = normalizePhone(req.body?.phone), password = String(req.body?.password ?? "");
  if (!isValidPhone(phone) || !password) return bad(res, 400, "invalid_credentials", "شماره موبایل و رمز عبور را کامل وارد کنید.");
  const row = await db.get("SELECT * FROM users WHERE phone = ?", [phone]);
  if (!row || !verifyPassword(password, row.password_hash)) return bad(res, 401, "invalid_credentials", "شماره موبایل یا رمز عبور اشتباه است.");
  const token = await createSession(row.id);
  const addresses = (await db.all("SELECT * FROM addresses WHERE user_id = ? ORDER BY id ASC", [row.id])).map(mapAddress);
  res.json({ token, user: mapUser(row), addresses });
});
router.post("/logout", async (req, res) => { await unbindNotificationSession(bearerToken(req),"customer"); res.json({ ok: true }); });
router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));
router.patch("/profile", requireAuth, async (req, res) => {
  const firstName = sanitizeName(req.body?.firstName ?? req.user.firstName), lastName = sanitizeName(req.body?.lastName ?? req.user.lastName);
  const password = req.body?.password ? String(req.body.password) : null;
  if (password !== null && password.length < 6) return bad(res, 400, "weak_password", "رمز عبور جدید باید حداقل ۶ کاراکتر باشد.");
  if (password !== null) {
    await db.run("UPDATE users SET first_name = ?, last_name = ?, password_hash = ? WHERE id = ?", [firstName, lastName, hashPassword(password), req.user.id]);
    await db.run("DELETE FROM sessions WHERE user_id = ? AND token != ?", [req.user.id, req.token]);
  } else await db.run("UPDATE users SET first_name = ?, last_name = ? WHERE id = ?", [firstName, lastName, req.user.id]);
  res.json({ user: mapUser(await db.get("SELECT * FROM users WHERE id = ?", [req.user.id])) });
});
export default router;
