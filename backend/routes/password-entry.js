import { Router } from "express";
import crypto from "node:crypto";
import { db, mapUser, mapAddress } from "../db.js";
import {
  normalizePhone,
  isValidPhone,
  loginThrottle,
  verifyPassword,
} from "../auth.js";
const router = Router();
const attempts = new Map(),
  windowMs = 15 * 60000;
function entryThrottle(req, res, next) {
  const now = Date.now(),
    key = req.ip || "unknown";
  for (const [ip, row] of attempts)
    if (now - row.at >= windowMs) attempts.delete(ip);
  const row = attempts.get(key) || { at: now, n: 0 };
  if (row.n >= 30)
    return res
      .status(429)
      .json({
        error: { message: "تعداد درخواست‌ها زیاد است؛ کمی بعد تلاش کنید." },
      });
  row.n++;
  attempts.set(key, row);
  next();
}
router.post(
  "/auth/password-entry",
  entryThrottle,
  loginThrottle,
  async (req, res) => {
    const phone = normalizePhone(req.body?.phone),
      password = String(req.body?.password ?? ""),
      role = req.body?.role ?? "customer";
    if (
      !isValidPhone(phone) ||
      !["customer", "seller", "courier"].includes(role) ||
      !password ||
      password.length > 128
    )
      return res
        .status(400)
        .json({ error: { message: "شماره و رمز عبور معتبر وارد کنید." } });
    const table = {
      customer: "users",
      seller: "seller_accounts",
      courier: "courier_accounts",
    }[role];
    try {
      const result = await db.transaction(async (tx) => {
        let account = await tx.get(
          `SELECT * FROM ${table} WHERE phone = ? FOR UPDATE`,
          [phone],
        );
        if (account) {
          if (
            !verifyPassword(password, account.password_hash) ||
            (role === "seller" && !account.active)
          )
            return null;
        } else {
          throw Object.assign(new Error("برای ثبت‌نام ابتدا شماره موبایل را با کد پیامکی تأیید کنید."), {status: 403, code: "otp_signup_required"});
        }
        const token = crypto.randomBytes(32).toString("hex"),
          session = {
            customer: ["sessions", "user_id"],
            seller: ["seller_sessions", "seller_id"],
            courier: ["courier_sessions", "courier_id"],
          }[role];
        await tx.run(
          `INSERT INTO ${session[0]} (token,${session[1]},created_at) VALUES (?,?,?)`,
          [token, account.id, new Date().toISOString()],
        );
        if (role !== "customer") return { token };
        await tx.run("UPDATE users SET last_login_at=?,last_seen_at=? WHERE id=?", [new Date().toISOString(),new Date().toISOString(),account.id]);
        const addresses = (
          await tx.all(
            "SELECT * FROM addresses WHERE user_id = ? ORDER BY id ASC",
            [account.id],
          )
        ).map(mapAddress);
        return { token, user: mapUser(account), addresses };
      });
      if (!result)
        return res
          .status(401)
          .json({
            error: {
              message: "شماره یا رمز عبور اشتباه است یا حساب غیرفعال شده است.",
            },
          });
      res.json(result);
    } catch (e) {
      if (e.code === "ER_DUP_ENTRY")
        return res
          .status(409)
          .json({
            error: {
              message:
                "این شماره هم‌زمان ثبت شد؛ دوباره با رمز حساب وارد شوید.",
            },
          });
      throw e;
    }
  },
);
export default router;
