export const PANEL_ORIGINS = [
  "https://admin.nazarabadshop.ir",
  "https://cor.nazarabadshop.ir",
  "https://my.nazarabadshop.ir",
  "https://sel.nazarabadshop.ir",
];
// LAN development (phone/another computer) is not localhost in the browser.
// Keep private-network origins development-only; never allow arbitrary domains.
export function isDevelopmentOrigin(origin){
  if(process.env.NODE_ENV === "production" || typeof origin!=="string")return false;
  try{
    const url=new URL(origin);
    if(!["http:","https:"].includes(url.protocol)||url.origin!==origin||url.username||url.password)return false;
    const host=url.hostname;
    if(["localhost","127.0.0.1","[::1]"].includes(host))return true;
    if(!/^\d+\.\d+\.\d+\.\d+$/.test(host))return false;
    const parts=host.split('.').map(Number);
    if(parts.some(n=>n<0||n>255))return false;
    return parts[0]===10 || parts[0]===192&&parts[1]===168 || parts[0]===172&&parts[1]>=16&&parts[1]<=31;
  }catch{return false;}
}
export function panelCors(req, res, next) {
  const origin = req.headers.origin;
  res.vary("Origin");
  const extra = String(process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((x) => x.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const local = isDevelopmentOrigin(origin);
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
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Store-Id, X-Notification-Role");
  res.set("Access-Control-Expose-Headers", "Content-Disposition");
  res.set("Access-Control-Max-Age", "600");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
}
