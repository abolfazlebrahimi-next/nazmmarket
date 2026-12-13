import { makeRequestId } from "../../shared/requestId.mjs";
import { useEffect, useRef, useState } from "react";
type Api = (p: string, i?: RequestInit) => Promise<any>;
const labels: Record<string, string> = {
  queued: "در صف",
  sending: "در حال ارسال",
  accepted: "پذیرفته‌شده؛ تحویل نامشخص",
  rejected: "ردشده",
  unknown: "نامشخص؛ قبل از ارسال دوباره پیگیری کنید",
};
export default function SmsCenter({ api }: { api: Api }) {
  const [data, setData] = useState<any>({ messages: [], otp: [] }),
    [recipients, setRecipients] = useState(""),
    [text, setText] = useState(""),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [credit, setCredit] = useState<number | null>(null);
  const key = useRef(""),
    last = useRef("");
  async function load() {
    try {
      setData(await api("/sms"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => clearInterval(timer);
  }, []);
  async function send() {
    if (!confirm || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const payload = JSON.stringify({ recipients, text });
      if (last.current !== payload) {
        key.current = makeRequestId();
        last.current = payload;
      }
      const result = await api("/sms/send", {
        method: "POST",
        body: JSON.stringify({
          recipients,
          text,
          confirm: true,
          requestId: key.current,
        }),
      });
      setSuccess(
        result.replayed
          ? "این درخواست قبلاً ثبت شده است؛ دوباره ارسال نشد. وضعیت را در جدول بررسی کنید."
          : "درخواست در صف ثبت شد؛ هنوز به معنی ارسال یا تحویل نیست. وضعیت در جدول به‌روزرسانی می‌شود.",
      );
      setConfirm(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="sms-center">
      <h2>مرکز پیامک — ارسال تکی و انبوه</h2>
      <p>
        هر نوبت حداکثر ۱۰۰ شماره؛ شماره‌ها را با فاصله یا خط جدید جدا کنید. فقط
        برای گیرندگان دارای رضایت ارسال کنید. پذیرش سرویس به معنی تحویل به گوشی
        نیست.
      </p>
      {data.configuration && <p role="status">{data.configuration.message}</p>}
      {data.configuration?.creditEnabled === false && (
        <p>
          برای استعلام اعتبار، MELIPAYAMAK_CREDIT_URL را در env خصوصی بک‌اند
          تنظیم و سرور را ری‌استارت کنید.
        </p>
      )}
      <button
        type="button"
        disabled={busy || data.configuration?.creditEnabled !== true}
        onClick={async () => {
          try {
            const r = await api("/sms/credit");
            setCredit(r.amountToman);
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        استعلام اعتبار واقعی
      </button>
      {credit !== null && <p>اعتبار: {credit.toLocaleString("fa-IR")} تومان</p>}
      <label>
        شماره‌ها
        <textarea
          value={recipients}
          onChange={(e) => setRecipients(e.target.value)}
          placeholder="09123456789"
          dir="ltr"
        />
      </label>
      <label>
        متن پیامک
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={700}
        />
      </label>
      <p>
        {text.length.toLocaleString("fa-IR")} نویسه؛ پیام بلند ممکن است چند بخش
        محاسبه شود.
      </p>
      <label>
        <input
          type="checkbox"
          checked={confirm}
          onChange={(e) => setConfirm(e.target.checked)}
        />{" "}
        هزینه و گیرندگان را تأیید می‌کنم.
      </label>
      <button
        disabled={
          !confirm ||
          busy ||
          data.configuration?.sendEnabled !== true ||
          !text.trim() ||
          !recipients.trim()
        }
        onClick={() => void send()}
      >
        ثبت در صف ارسال
      </button>
      <button onClick={() => void load()}>به‌روزرسانی وضعیت</button>
      {success && <p role="status">{success}</p>}
      {error && <p role="alert">{error}</p>}
      <h3>ارسال‌های مدیر</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>زمان</th>
              <th>شماره</th>
              <th>وضعیت</th>
              <th>شناسه پیگیری سرویس</th>
            </tr>
          </thead>
          <tbody>
            {data.messages.map((r: any) => (
              <tr key={r.id}>
                <td>{r.created_at}</td>
                <td dir="ltr">{r.recipient}</td>
                <td>{labels[r.status] || r.status}</td>
                <td>{r.provider_id || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>پیگیری درخواست‌های OTP</h3>
      <p>
        این گزارش شامل کد ورود یا شماره مشتری نیست. شناسهٔ درخواست و زمان را
        برای پیگیری با گزارش تحویل پنل سرویس تطبیق دهید؛ نبود شناسه سرویس یعنی
        API آن را برنگردانده است.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>زمان UTC</th>
              <th>درخواست</th>
              <th>کاربرد</th>
              <th>شناسه سرویس</th>
              <th>وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {data.otp.map((r: any) => (
              <tr key={r.request_id}>
                <td>{r.created_at}</td>
                <td>{r.request_id}</td>
                <td>{r.purpose}</td>
                <td>{r.provider_id || "—"}</td>
                <td>{labels[r.status] || r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
