import { useEffect, useState } from "react";
type Row = Record<string, any>;
const labels: Record<string, string> = {
  reset_code: "بازنشانی کد تحویل",
  prepare: "تأیید سفارش / شروع آماده‌سازی",
  ready: "آمادهٔ تحویل",
  assign: "تخصیص یا تعویض سفیر",
  unassign: "آزادسازی سفیر پیش از دریافت بسته",
  pause: "توقف جست‌وجوی سفیر",
  resume: "ازسرگیری جست‌وجوی سفیر",
  seller_delivery: "ارسال توسط فروشگاه",
  ship: "ثبت دریافت بسته توسط سفیر",
  complete: "اتمام سفر / تحویل دستی بدون کد",
  cancel: "لغو سفارش",
};
export default function OrderControl({
  id,
  api,
  onChanged,
  onClose,
}: {
  id: string;
  api: (p: string, i?: RequestInit) => Promise<any>;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [data, setData] = useState<Row | null>(null),
    [action, setAction] = useState(""),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    try {
      setData(await api(`/orders/${id}/control`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, [id]);
  const status = Number(data?.order.status),
    mode = data?.order.deliveryMode;
  const options =
    status === -1 ? ["cancel"] : status === 1
      ? ["prepare", "cancel"]
      : status === 2
        ? ["ready", "cancel"]
        : status === 3
          ? [
              ...(mode === "courier"
                ? [
                    "assign",
                    ...(data?.delivery
                      ? ["ship", "unassign"]
                      : ["pause", "resume", "seller_delivery"]),
                  ]
                : []),
              ...(mode === "seller" ? ["seller_delivery"] : []),
              ...(mode === "pickup" ? ["complete"] : []),
              "cancel",
            ]
          : status === 4
            ? [
                "complete",
                ...(mode === "courier" ? ["reset_code"] : []),
                "cancel",
              ]
            : [];
  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="modal admin-order-control"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-control-title"
      >
        <header>
          <h2 id="order-control-title">کنترل سفارش {id}</h2>
          <button disabled={busy} onClick={onClose} aria-label="بستن">
            ×
          </button>
        </header>
        {error && (
          <p className="alert error" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <p role="status">در حال دریافت جزئیات…</p>
        ) : !data ? (
          <button onClick={() => void load()}>تلاش دوباره</button>
        ) : (
          <>
            <section className="panel"><h3>جزئیات مالی (تومان)</h3><p>جمع کالا: {Number(data.order.subtotal).toLocaleString('fa-IR')} · تخفیف کل: {Number(data.order.discount).toLocaleString('fa-IR')}</p><p>تخفیف سهم فروشنده: {Number(data.order.sellerDiscount||0).toLocaleString('fa-IR')} · سهم پلتفرم: {Number(data.order.platformDiscount||0).toLocaleString('fa-IR')}</p><p>کرایه مشتری: {Number(data.order.delivery||0).toLocaleString('fa-IR')} · هزینه مشتری: {Number(data.order.customerVat||0).toLocaleString('fa-IR')} · کل فاکتور: {Number(data.order.total).toLocaleString('fa-IR')}</p><p>سهم کیف پول: {Number(data.order.walletContribution||0).toLocaleString('fa-IR')} · سهم پرداخت بیرونی: {Math.max(0,Number(data.order.total)-Number(data.order.walletContribution||0)).toLocaleString('fa-IR')}</p><p>خالص کالای فروشنده: {Number(data.order.sellerNetAmount||0).toLocaleString('fa-IR')} · کسر درصد: {Number(data.order.sellerCommission||0).toLocaleString('fa-IR')} · وضعیت پرداخت: {({paid:'پرداخت شده',unpaid:'پرداخت نشده',refunded:'بازگشت به کیف پول'} as Record<string,string>)[data.order.paymentStatus]||'نامشخص'}</p></section>
            <p>
              مرحلهٔ فعلی: {status} · روش ارسال:{" "}
              {mode === "courier"
                ? "پیک"
                : mode === "seller"
                  ? "فروشگاه"
                  : "حضوری"}{" "}
              {data.delivery ? `· سفیر ${data.delivery.courier_id}` : ""}
            </p>
            <p>
              هر مداخله با دلیل ثبت می‌شود. اتمام دستی بدون کد، فقط پس از تحویل
              واقعی بسته مجاز است. عملیات بانکی خارجی از اینجا انجام نمی‌شود.
            </p>
            {options.length > 0 ? (
              <form
                className="product-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!action) return;
                  const f = new FormData(e.currentTarget);
                  if (
                    !window.confirm(
                      `${labels[action]} برای سفارش ${id} ثبت شود؟`,
                    )
                  )
                    return;
                  setBusy(true);
                  setError("");
                  try {
                    await api(`/orders/${id}/control`, {
                      method: "POST",
                      body: JSON.stringify({
                        action,
                        reason,
                        expectedStatus: status,
                        courierId: Number(f.get("courierId")),
                        confirmDelivered: f.get("confirmDelivered") === "on",
                        confirmReturned: f.get("confirmReturned") === "on",
                        restock: f.get("restock") === "on",
                      }),
                    });
                    setAction("");
                    setReason("");
                    await load();
                    onChanged();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  عملیات
                  <select
                    required
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                    disabled={busy}
                  >
                    <option value="">انتخاب عملیات</option>
                    {options.map((a) => (
                      <option key={a} value={a}>
                        {labels[a]}
                      </option>
                    ))}
                  </select>
                </label>
                {action === "assign" && (
                  <label>
                    سفیر فعال و بدون سفر
                    <select name="courierId" required disabled={busy}>
                      <option value="">انتخاب سفیر</option>
                      {data.couriers.map((c: Row) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} — {c.id}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  دلیل مداخله
                  <textarea
                    required
                    minLength={5}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    disabled={busy}
                  />
                </label>
                {action === "complete" && (
                  <label>
                    <input type="checkbox" name="confirmDelivered" required />{" "}
                    تحویل واقعی بسته به مشتری را تأیید می‌کنم.
                  </label>
                )}
                {action === "cancel" && (
                  <>
                    <p>
                      فقط مبلغ پرداخت‌شده به کیف پول مشتری برمی‌گردد؛ برای سفارش
                      پرداخت‌نشده اعتبار ساختگی ایجاد نمی‌شود.
                    </p>
                    {status === 4 && (
                      <label>
                        <input
                          type="checkbox"
                          name="confirmReturned"
                          required
                        />{" "}
                        بستهٔ در حال ارسال تعیین تکلیف شده و برگشته است.
                      </label>
                    )}
                    <label>
                      <input type="checkbox" name="restock" /> کالاها واقعاً
                      قابل فروش‌اند؛ موجودی برگردانده شود.
                    </label>
                  </>
                )}
                <button className="primary" disabled={busy || !action}>
                  {busy ? "در حال ثبت…" : "ثبت عملیات مدیریتی"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setAction("");
                    void load();
                  }}
                >
                  تازه‌سازی جزئیات
                </button>
              </form>
            ) : (
              <p>
                این سفارش نهایی شده است؛ تغییر مجدد وضعیت و تسویه مجدد مجاز
                نیست.
              </p>
            )}
            <h3>سوابق مداخلهٔ مدیریت</h3>
            {data.audit.length === 0 ? (
              <p>مداخله‌ای ثبت نشده است.</p>
            ) : (
              <ol>
                {data.audit.map((a: Row, i: number) => (
                  <li key={i}>
                    <b>{labels[a.action] || a.action}</b> ·{" "}
                    {new Date(a.created_at).toLocaleString("fa-IR")}
                    <p>{a.reason}</p>
                    <small>
                      {a.from_status} ← {a.to_status}
                    </small>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </section>
    </div>
  );
}
