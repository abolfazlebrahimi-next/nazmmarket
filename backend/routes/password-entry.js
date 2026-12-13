import { Router } from "express";
import crypto from "node:crypto";
import { db, mapUser, mapAddress } from "../db.js";
import {
  normalizePhone,
  isValidPhone,
  loginThrottle,
  hashPassword,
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
          if (password.length < 10)
            throw Object.assign(
              new Error("برای ساخت حساب، رمز حداقل ۱۰ نویسه انتخاب کنید."),
              { status: 400 },
            );
          if (role !== "customer") {
            const signupToken = crypto.randomBytes(32).toString("hex"),
              now = Date.now();
            // This proves only a password signup request, NOT SMS ownership of a phone.
            await tx.run(
              "INSERT INTO auth_otp_challenges (token_hash,phone,purpose,expires_at,created_at) VALUES (?,?,?,?,?)",
              [
                crypto.createHash("sha256").update(signupToken).digest("hex"),
                phone,
                `${role}_password_signup`,
                now + 10 * 60000,
                now,
              ],
            );
            return {
              needsRegistration: true,
              signupToken,
              phoneVerified: false,
            };
          }
          const info = await tx.run(
            "INSERT INTO users (phone,password_hash,first_name,last_name,created_at) VALUES (?,?,?,?,?)",
            [phone, hashPassword(password), "", "", new Date().toISOString()],
          );
          account = await tx.get("SELECT * FROM users WHERE id = ?", [
            info.insertId,
          ]);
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
