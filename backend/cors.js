export const PANEL_ORIGINS = [
  "https://admin.nazarabadshop.ir",
  "https://cor.nazarabadshop.ir",
  "https://my.nazarabadshop.ir",
  "https://sel.nazarabadshop.ir",
];
export function panelCors(req, res, next) {
  const origin = req.headers.origin;
  res.vary("Origin");
  const extra = String(process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((x) => x.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const local =
    process.env.NODE_ENV !== "production" &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || "");
  if (
    origin &&
    !PANEL_ORIGINS.includes(origin) &&
    !extra.includes(origin) &&
    !local
  )
    return res
      .status(403)
      .json({
        error: {
          code: "origin_not_allowed",
          message: "دامنهٔ این پنل مجوز اتصال به API را ندارد.",
        },
      });
  if (origin) res.set("Access-Control-Allow-Origin", origin);
  res.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Store-Id");
  res.set("Access-Control-Expose-Headers", "Content-Disposition");
  res.set("Access-Control-Max-Age", "600");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
}
