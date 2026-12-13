import { useState } from "react";
import { api } from "../api/client";
import type { AppCtx } from "../ctx";
import type { Order } from "../data";
export default function PaymentPending({
  c,
  order,
}: {
  c: AppCtx;
  order: Order;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "ارتباط با پرداخت برقرار نشد.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="my-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-xs leading-7">
      <p>
        آماده‌سازی این سفارش فقط پس از تأیید پرداخت شروع می‌شود. اگر واریز
        کرده‌اید ابتدا «بررسی پرداخت» را بزنید؛ دوباره پول واریز نکنید.
      </p>
      <p>
        مبلغ دقیق قابل واریز را از صفحهٔ بزن‌به‌کارت کپی کنید؛ ممکن است برای
        شناسایی پرداخت با مبلغ فاکتور کمی متفاوت باشد.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          disabled={busy}
          className="rounded-xl bg-brand px-4 py-2 font-bold text-white disabled:opacity-50"
          onClick={() =>
            void run(async () => {
              const r = await api.payments.start(order.id);
              const u = new URL(r.checkoutUrl);
              if (
                u.origin !== "https://bezanbecard.com" ||
                !u.pathname.startsWith("/pay/")
              )
                throw new Error("نشانی پرداخت معتبر نیست.");
              window.location.assign(u.href);
            })
          }
        >
          ادامهٔ پرداخت
        </button>
        <button
          disabled={busy}
          className="rounded-xl border border-sky-200 bg-white px-4 py-2 text-brand disabled:opacity-50"
          onClick={() =>
            void run(async () => {
              const r = await api.payments.verify(order.id);
              await c.refreshOrders();
              setMessage(
                r.order.paymentStatus === "paid"
                  ? "پرداخت تأیید شد."
                  : "پرداخت هنوز تأیید نهایی نشده است؛ بعداً دوباره بررسی کنید.",
              );
            })
          }
        >
          بررسی پرداخت
        </button>
        <button
          disabled={busy}
          className="px-2 py-2 text-red-700 disabled:opacity-50"
          onClick={() =>
            void run(async () => {
              if (!window.confirm("سفارش پرداخت‌نشده لغو شود؟")) return;
              await api.orders.cancel(order.id);
              await c.refreshOrders();
            })
          }
        >
          لغو سفارش
        </button>
      </div>
      {message && (
        <p role="status" className="mt-3">
          {message}
        </p>
      )}
    </section>
  );
}
