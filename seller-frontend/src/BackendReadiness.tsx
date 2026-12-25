import { apiUrl } from "../../shared/apiBaseLocal";
import { useCallback, useEffect, useState } from "react";
type State = "checking" | "ready" | "outdated" | "unreachable";
export function useBackendReadiness(enabled: boolean) {
  const [state, setState] = useState<State>("checking");
  const check = useCallback(async () => {
    try {
      const response = await fetch(apiUrl("/health"), {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        setState("unreachable");
        return;
      }
      const data = await response.json();
      setState(
        data.capabilities?.sellerDispatch === true &&
          data.capabilities?.sellerSelfDelivery === true
          ? "ready"
          : "outdated",
      );
    } catch {
      setState("unreachable");
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void check();
    const timer = window.setInterval(() => void check(), 15000);
    return () => window.clearInterval(timer);
  }, [enabled, check]);
  return { state, check };
}
export default function BackendReadiness({
  state,
  check,
}: {
  state: State;
  check: () => Promise<void>;
}) {
  if (state === "ready")
    return (
      <p className="backend-ready" role="status">
        اتصال به بک‌اند دارای قابلیت ارسال فروشگاه و مدیریت جست‌وجوی سفیر تأیید
        شد.
      </p>
    );
  return (
    <section className="backend-readiness" role="alert">
      <h3>
        {state === "checking"
          ? "در حال بررسی نسخهٔ بک‌اند…"
          : state === "outdated"
            ? "نسخهٔ قدیمی بک‌اند هنوز در حال اجراست"
            : "اتصال به بک‌اند قابل تأیید نیست"}
      </h3>
      <p>
        عملیات ارسال فروشگاه و توقف یا ارسال دوبارهٔ درخواست تا اتصال به بک‌اند
        سازگار غیرفعال‌اند؛ سفارش شما تغییر نکرده است.
      </p>
      <p>
        این پنل به API اصلی متصل است. مدیر سرور باید نسخهٔ به‌روز بک‌اند را روی سرور اصلی منتشر و راه‌اندازی مجدد کند؛ اجرای بک‌اند محلی مقصد این پنل را تغییر نمی‌دهد.
      </p>
      <p>
        نشانی API از <bdi>shared/backendUrl.mjs</bdi> خوانده می‌شود. پس از تغییر آن، هر چهار فرانت را دوباره بیلد و منتشر کنید. خطای گواهی HTTPS یا مجوز دامنه باید در سرور اصلاح شود.
      </p>
      <button type="button" className="btn secondary" onClick={()=>void check()}>بررسی دوبارهٔ اتصال</button>
    </section>
  );
}
