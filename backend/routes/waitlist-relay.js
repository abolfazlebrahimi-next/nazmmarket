import { Router } from "express";
import { loginThrottle } from "../auth.js";
const router = Router(),
  hits = new Map();
const UPSTREAM = "https://nazarabadshop.ir/api";
const fail = (res, status, message) =>
  res
    .status(status)
    .json({ success: false, error: { code: "waitlist_relay_error", message } });
router.use((req, res, next) =>
  req.path === "/auth/login" ? loginThrottle(req, res, next) : next(),
);
// Fixed upstream and explicit path/method allowlist. Never a generic URL proxy.
router.use(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const path = req.path;
  const auth =
    /^\/auth\/(login|refresh|logout)$/.test(path) && req.method === "POST";
  const read = /^\/(stats|export|waitlist)$/.test(path) && req.method === "GET";
  const detail =
    /^\/waitlist\/[A-Za-z0-9_-]{1,80}$/.test(path) &&
    ["GET", "PATCH", "DELETE"].includes(req.method);
  if (!auth && !read && !detail)
    return fail(res, 404, "مسیر سرویس لیست انتظار معتبر نیست.");
  if (
    !auth &&
    !/^Bearer [A-Za-z0-9._~+/-]+=*$/.test(req.headers.authorization || "")
  )
    return fail(res, 401, "ورود مستقل به سرویس لیست انتظار الزامی است.");
  const now = Date.now(),
    ip = req.ip || "unknown";
  for (const [key, value] of hits) if (now - value.at > 60000) hits.delete(key);
  const hit = hits.get(ip) || { at: now, n: 0 };
  if (++hit.n > 120)
    return fail(
      res,
      429,
      "درخواست‌های لیست انتظار زیاد است؛ یک دقیقه بعد تلاش کنید.",
    );
  hits.set(ip, hit);
  const url = new URL(`${UPSTREAM}/v1/admin${path}`);
  url.search = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const headers = {
    Accept:
      req.path === "/export"
        ? "text/csv, application/json"
        : "application/json",
  };
  if (!auth) headers.Authorization = req.headers.authorization;
  let body;
  if (["POST", "PATCH"].includes(req.method)) {
    const fields =
      path === "/auth/login"
        ? ["username", "password"]
        : path.startsWith("/auth/")
          ? ["refresh_token"]
          : ["first_name", "last_name", "phone", "role", "status"];
    body = JSON.stringify(
      Object.fromEntries(
        fields
          .filter((k) => Object.hasOwn(req.body || {}, k))
          .map((k) => [k, req.body[k]]),
      ),
    );
    headers["Content-Type"] = "application/json";
  }
  try {
    const upstream = await fetch(url, {
      method: req.method,
      headers,
      ...(body ? { body } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    const reader = upstream.body?.getReader(),
      chunks = [];
    let size = 0;
    if (reader)
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 10 * 1024 * 1024) {
          await reader.cancel();
          return fail(res, 502, "پاسخ سرویس لیست انتظار بیش از حد بزرگ است.");
        }
        chunks.push(Buffer.from(value));
      }
    const type = upstream.headers.get("content-type") || "";
    if (
      !/^(application\/json|text\/csv)(?:;|$)/i.test(type) &&
      upstream.status !== 204
    )
      return fail(
        res,
        502,
        "هاست PHP پاسخ JSON یا CSV معتبر نداده است؛ مسیر API هاست را بررسی کنید.",
      );
    res.status(upstream.status);
    if (type) res.set("Content-Type", type);
    const disposition = upstream.headers.get("content-disposition");
    if (disposition && !/[\r\n]/.test(disposition))
      res.set("Content-Disposition", disposition);
    res.send(Buffer.concat(chunks));
  } catch {
    return fail(
      res,
      502,
      "API اصلی به سرویس PHP لیست انتظار دسترسی ندارد؛ شبکه، گواهی HTTPS و فعال‌بودن سرویس هاست را بررسی کنید.",
    );
  }
});
export default router;
