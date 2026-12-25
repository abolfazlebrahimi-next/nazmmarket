import { userFacingError } from "../../shared/userFacingError.mjs";
import { apiUrl, apiMedia } from "../../shared/apiBase";
export type Courier = {
  id: number;
  fullName: string;
  phone: string;
  active: boolean;
  online: boolean;
  lat?: number | null;
  lng?: number | null;
  verificationStatus: string;
  rejectionReason: string;
  hasPortrait?: boolean;
};
export const TOKEN = "naz_courier_token";
/* نشست سفیر باید با بستن پنل/مرورگر از بین نرود؛ در localStorage نگه می‌داریم. */
export function getToken(): string | null {
  try {
    const t = localStorage.getItem(TOKEN);
    if (t) return t;
    const legacy = sessionStorage.getItem(TOKEN);
    if (legacy) {
      localStorage.setItem(TOKEN, legacy);
      sessionStorage.removeItem(TOKEN);
      return legacy;
    }
    return null;
  } catch {
    try { return sessionStorage.getItem(TOKEN); } catch { return null; }
  }
}
export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN, token);
    else {
      localStorage.removeItem(TOKEN);
      sessionStorage.removeItem(TOKEN);
    }
  } catch {
    try {
      if (token) sessionStorage.setItem(TOKEN, token);
      else sessionStorage.removeItem(TOKEN);
    } catch { /* Private/restricted browsers can block both stores. */ }
  }
}
export async function api<T = any>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let r: Response;
  try {
    r = await fetch(apiUrl("/courier" + path), { ...init, headers });
  } catch {
    throw new Error(
      userFacingError(null, 0),
    );
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && path != "/auth/login" && path !== "/auth/password")
      window.dispatchEvent(new Event("courier-expired"));
    const serverMessage = d?.error?.message;
    const fallback =
      r.status === 401 && path !== "/auth/login" && path !== "/auth/password"
        ? "نشست شما پایان یافته است؛ دوباره وارد حساب سفیر شوید."
        : path === "/auth/login"
          ? "ورود انجام نشد؛ شماره موبایل و رمز عبور را بررسی کنید."
          : path === "/auth/register"
            ? "ثبت‌نام سفیر انجام نشد؛ اطلاعات واردشده را بررسی کنید."
            : "درخواست پنل سفیر انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.";
    const message =
      typeof serverMessage === "string" && serverMessage.trim()
        ? serverMessage
        : fallback;
    const reference = d?.error?.requestId;
    throw new Error(
      reference ? `${userFacingError(message, r.status)} (شناسه پیگیری: ${reference})` : userFacingError(message, r.status),
    );
  }
  return apiMedia(d);
}
export const json = (body: unknown, method = "POST") => ({
  method,
  body: JSON.stringify(body),
});
export const money = (n: unknown) => Number(n || 0).toLocaleString("fa-IR");
export const verifyLabel: Record<string, string> = {
  unsubmitted: "احراز هویت شروع نشده",
  pending: "در حال بررسی مدارک",
  approved: "هویت تأیید شده",
  rejected: "درخواست رد شده",
  needs_correction: "مدارک نیاز به اصلاح دارد",
};
