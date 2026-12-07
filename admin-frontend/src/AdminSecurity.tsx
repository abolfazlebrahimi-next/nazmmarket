import { useEffect, useState } from "react";
type Api = (path: string, init?: RequestInit) => Promise<any>;
export default function AdminSecurity({ api }: { api: Api }) {
  const [phone, setPhone] = useState(""),
    [challenge, setChallenge] = useState<{
      challenge: string;
      phoneHint: string;
    } | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api("/security")
      .then((r) => {
        if (live) setPhone(r.phone);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [api]);
  return (
    <section className="panel">
      <h2>امنیت ورود دومرحله‌ای مدیر</h2>
      <p>
        کد ورود پس از رمز عبور به شمارهٔ زیر ارسال می‌شود. برای تغییر شماره، رمز
        مدیر و کد ارسال‌شده به شمارهٔ فعلی لازم است. پس از تغییر، تمام نشست‌ها
        بسته می‌شوند.
      </p>
      <form
        className="product-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const form = new FormData(e.currentTarget);
          try {
            if (!challenge) {
              const r = await api("/security/phone/request", {
                method: "POST",
                body: JSON.stringify(Object.fromEntries(form)),
              });
              setChallenge(r);
            } else {
              await api("/security/phone/confirm", {
                method: "POST",
                body: JSON.stringify({
                  challenge: challenge.challenge,
                  code: form.get("code"),
                }),
              });
              window.location.reload();
            }
          } catch (e) {
            setError(e instanceof Error ? e.message : "ثبت تغییر انجام نشد.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {!challenge ? (
          <>
            <label>
              شمارهٔ دریافت کد (جدید)
              <input
                name="phone"
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}"
              />
            </label>
            <label>
              نام کاربری مدیر
              <input name="username" required autoComplete="username" />
            </label>
            <label>
              رمز عبور مدیر
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
              />
            </label>
          </>
        ) : (
          <>
            <p>
              کد به شمارهٔ فعلی {challenge.phoneHint} درخواست شد. شمارهٔ جدید
              هنوز ذخیره نشده است.
            </p>
            <label>
              کد تأیید شمارهٔ فعلی
              <input
                name="code"
                inputMode="numeric"
                dir="ltr"
                autoComplete="one-time-code"
                minLength={4}
                maxLength={12}
                required
              />
            </label>
          </>
        )}
        {error && (
          <p className="alert error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? "در حال بررسی…"
            : challenge
              ? "تأیید تغییر شماره و خروج"
              : "دریافت کد تأیید تغییر شماره"}
        </button>
        {challenge && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setChallenge(null)}
          >
            انصراف
          </button>
        )}
      </form>
    </section>
  );
}
