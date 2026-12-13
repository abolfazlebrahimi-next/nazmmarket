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
    [mode, setMode] = useState<"single" | "bulk">("single"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [credit, setCredit] = useState<number | null>(null);
  const key = useRef(""),
    last = useRef("");
  const normalized = recipients
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const parts = normalized
    .split(/[\s,،;]+/)
    .filter(Boolean)
    .map((p) => p.replace(/\D/g, ""));
  const unique = [...new Set(parts)],
    invalid = unique.filter((p) => !/^09\d{9}$/.test(p));
  const count = unique.length,
    duplicates = parts.length - count;
  const recipientError = !count
    ? "شمارهٔ گیرنده را وارد کنید."
    : invalid.length
      ? `${invalid.length.toLocaleString("fa-IR")} شماره نامعتبر است؛ هر شماره باید ۱۱ رقم و با ۰۹ شروع شود.`
      : count > 100
        ? "هر درخواست حداکثر ۱۰۰ گیرنده دارد."
        : mode === "single" && count !== 1
          ? "برای چند شماره، حالت ارسال انبوه را انتخاب کنید."
          : "";
  const ready =
    data.configuration?.sendEnabled === true &&
    !recipientError &&
    Boolean(text.trim());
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
    if (!confirm || busy || !ready) return;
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
      <header className="sms-heading">
        <div>
          <p className="sms-eyebrow">ارتباط با مشتریان</p>
          <h2>ارسال پیامک</h2>
          <p>
            شماره را وارد کنید، پیام را بنویسید و پس از بازبینی، ارسال را تأیید
            کنید.
          </p>
        </div>
        <div className="sms-credit">
          <strong>
            {credit === null
              ? "اعتبار هنوز استعلام نشده"
              : `${credit.toLocaleString("fa-IR")} تومان`}
          </strong>
          <button
            type="button"
            disabled={busy || data.configuration?.creditEnabled !== true}
            onClick={async () => {
              setError("");
              try {
                const r = await api("/sms/credit");
                setCredit(r.amountToman);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            بررسی اعتبار پیامک
          </button>
        </div>
      </header>
      <div
        className={`sms-setup ${data.configuration?.sendEnabled ? "sms-setup-ready" : ""}`}
        role="status"
      >
        <strong>
          {!data.configuration
            ? "در حال بررسی اتصال به بک‌اند…"
            : data.configuration.sendEnabled
              ? "تنظیمات ارسال آماده است"
              : "ابتدا تنظیمات خط ارسال را تکمیل کنید"}
        </strong>
        <p>
          {data.configuration?.message ||
            "اگر این وضعیت ادامه داشت، فعال‌بودن بک‌اند را بررسی و دکمهٔ بررسی دوباره را بزنید."}
        </p>
        <button type="button" onClick={() => void load()}>
          بررسی دوبارهٔ تنظیمات
        </button>
      </div>
      <details
        className="sms-help"
        open={data.configuration?.sendEnabled === false}
      >
        <summary>راهنمای راه‌اندازی — فقط یک بار توسط مدیر فنی</summary>
        <ol>
          <li>
            در پنل ملی‌پیامک، بخش ارسال ساده، آدرس API و شمارهٔ خط فعال را
            بردارید؛ آدرس OTP یا دریافت اعتبار برای ارسال متن دلخواه نیست.
          </li>
          <li>
            در فایل خصوصی <code>backend/.env</code>، آدرس را در{" "}
            <code>MELIPAYAMAK_ADMIN_SMS_URL</code> و خط را در{" "}
            <code>MELIPAYAMAK_ADMIN_SMS_FROM</code> قرار دهید. اگر خالی باشند،
            تنظیمات پیامک سفارش‌ها استفاده می‌شود.
          </li>
          <li>
            برای نمایش اعتبار، آدرس دریافت اعتبار را در{" "}
            <code>MELIPAYAMAK_CREDIT_URL</code> بگذارید. سپس بک‌اند را ری‌استارت
            کنید.
          </li>
        </ol>
        <p>
          کلیدها را داخل این صفحه، فرانت، فایل example یا گیت نگذارید. آماده
          بودن تنظیمات، فعال‌بودن خط یا تحویل را تضمین نمی‌کند.
        </p>
      </details>
      <div className="sms-compose-grid">
        <section className="sms-step">
          <h3>
            <span>۱</span> گیرنده را مشخص کنید
          </h3>
          <div className="sms-mode" role="group" aria-label="نوع ارسال">
            <button
              type="button"
              aria-pressed={mode === "single"}
              disabled={busy}
              onClick={() => {
                setMode("single");
                setConfirm(false);
              }}
            >
              تکی — یک شماره
            </button>
            <button
              type="button"
              aria-pressed={mode === "bulk"}
              disabled={busy}
              onClick={() => {
                setMode("bulk");
                setConfirm(false);
              }}
            >
              انبوه — چند شماره
            </button>
          </div>
          <label htmlFor="sms-recipients">
            {mode === "single"
              ? "شماره موبایل گیرنده"
              : "شماره‌های گیرندگان (حداکثر ۱۰۰ شماره)"}
          </label>
          {mode === "single" ? (
            <input
              id="sms-recipients"
              type="tel"
              inputMode="tel"
              dir="ltr"
              value={recipients}
              disabled={busy}
              onChange={(e) => {
                setRecipients(e.target.value);
                setConfirm(false);
              }}
              placeholder="09123456789"
            />
          ) : (
            <textarea
              id="sms-recipients"
              dir="ltr"
              value={recipients}
              disabled={busy}
              onChange={(e) => {
                setRecipients(e.target.value);
                setConfirm(false);
              }}
              placeholder={"09123456789\n09123456780"}
            />
          )}
          <p>
            {mode === "single"
              ? "برای تست، ابتدا شمارهٔ خودتان را وارد کنید."
              : "هر شماره در یک خط؛ فاصله یا ویرگول هم قابل قبول است. این گزینه به همهٔ کاربران سایت خودکار پیام نمی‌فرستد."}
          </p>
          <p className="sms-recipient-summary">
            {count.toLocaleString("fa-IR")} شمارهٔ یکتا
            {duplicates > 0
              ? `؛ ${duplicates.toLocaleString("fa-IR")} شمارهٔ تکراری حذف می‌شود`
              : ""}
          </p>
          {recipients.trim() && recipientError && (
            <p role="alert">{recipientError}</p>
          )}
        </section>
        <section className="sms-step">
          <h3>
            <span>۲</span> متن پیام را بنویسید
          </h3>
          <label htmlFor="sms-text">پیام شما</label>
          <textarea
            id="sms-text"
            dir="auto"
            value={text}
            disabled={busy}
            onChange={(e) => {
              setText(e.target.value);
              setConfirm(false);
            }}
            maxLength={700}
            placeholder="مثال: مشتری عزیز، سفارش شما آمادهٔ تحویل است. نظرآباد شاپ"
          />
          <p>
            {text.length.toLocaleString("fa-IR")} از ۷۰۰ نویسه — پیام بلند ممکن
            است چندبخشی و پرهزینه‌تر باشد. هزینهٔ نهایی را تعرفهٔ سرویس تعیین
            می‌کند.
          </p>
        </section>
        <section className="sms-step sms-review">
          <h3>
            <span>۳</span> بازبینی و تأیید ارسال
          </h3>
          <p>
            گیرندگان: <strong>{count.toLocaleString("fa-IR")} شماره</strong>
          </p>
          <div className="sms-preview" dir="auto">
            {text.trim() || "پیش‌نمایش متن پیام شما اینجا نمایش داده می‌شود."}
          </div>
          <p>
            فقط به شماره‌هایی ارسال کنید که اجازهٔ دریافت پیام دارند. برای
            آزمایش، ابتدا یک پیام تکی به خودتان بفرستید.
          </p>
          <label className="sms-consent">
            <input
              type="checkbox"
              checked={confirm}
              disabled={busy || !ready}
              onChange={(e) => setConfirm(e.target.checked)}
            />{" "}
            متن، گیرندگان و کسر هزینه از اعتبار پیامک را تأیید می‌کنم.
          </label>
          <button
            type="button"
            className="sms-send-button"
            disabled={!confirm || busy || !ready}
            onClick={() => void send()}
          >
            {busy
              ? "در حال ثبت درخواست…"
              : `تأیید و ارسال به ${count.toLocaleString("fa-IR")} شماره`}
          </button>
          {!ready && (
            <p>
              {data.configuration?.sendEnabled !== true
                ? "ارسال تا کامل‌شدن تنظیمات بک‌اند غیرفعال است."
                : recipientError || "متن پیام را وارد کنید."}
            </p>
          )}
          {ready && !confirm && (
            <p>برای فعال‌شدن دکمه، تیک تأیید بالا را بزنید.</p>
          )}
        </section>
      </div>
      <div className="sms-history-heading">
        <h3>۴. نتیجه و پیگیری ارسال‌ها</h3>
        <button type="button" onClick={() => void load()}>
          به‌روزرسانی وضعیت
        </button>
      </div>
      <p>
        در صف: منتظر پردازش بک‌اند • در حال ارسال: درخواست در جریان است •
        پذیرفته‌شده: سرویس قبول کرده، تحویل هنوز تأیید نشده • ردشده/نامشخص: پیش
        از تلاش دوباره، گزارش ملی‌پیامک را بررسی کنید.
      </p>
      {success && <p role="status">{success}</p>}
      {error && <p role="alert">{error}</p>}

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
            {data.messages.length === 0 && (
              <tr>
                <td colSpan={4}>
                  هنوز پیامکی از این پنل ثبت نشده است. از مرحلهٔ ۱ شروع کنید.
                </td>
              </tr>
            )}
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
