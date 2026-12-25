import { userFacingError } from "./userFacingError.mjs";
import { useState, useEffect, useRef } from "react";
import { apiUrl as remoteApiUrl } from "./apiBase";
import { apiUrl as localApiUrl } from "./apiBaseLocal";
import AuthShell from "./authShell";
export const asciiDigits = (v: string) =>
  v
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");
export default function RoleLogin({
  role,
  onToken,
  onRegister,
}: {
  role: "seller" | "courier";
  onToken: (token: string) => Promise<void>;
  onRegister: (phone: string, signupToken: string, password?:string) => void;
}) {
  const apiUrl = role === "seller" ? localApiUrl : remoteApiUrl;
  const phoneInput = useRef<HTMLInputElement>(null);
  const [phone, setPhone] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [method, setMethod] = useState<"phone" | "password" | "code">("phone"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [seconds, setSeconds] = useState(0),
    [show, setShow] = useState(false),
    [hasPassword,setHasPassword]=useState(false);
  useEffect(()=>{
    if(method!=='phone')return;
    setHasPassword(false);if(!/^09\d{9}$/.test(phone))return;
    let active=true;const timer=setTimeout(()=>{void fetch(apiUrl('/auth/entry-method'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,role})}).then(r=>r.ok?r.json():null).then(r=>{if(active)setHasPassword(r?.method==='password');}).catch(()=>{});},400);
    return()=>{active=false;clearTimeout(timer);};
  },[phone,role,method]);
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  const call = async (path: string, body: unknown) => {
    const r = await fetch(apiUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok)
      throw new Error(
        userFacingError(data.error?.message, r.status),
      );
    return data;
  };
  const send = async () => {
    try{const entry=await call("/auth/entry-method",{phone,role});setHasPassword(entry.method==='password');}catch{/* Account lookup must not prevent OTP login. */}
    await call("/auth/otp/request", { phone, role });
    setMethod("code");
    setCode("");
    setSeconds(60);
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(userFacingError(e instanceof Error ? e.message : null));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell
      minimal
      roleLabel={role === "seller" ? "مرکز فروشندگان" : "همراه سفیر"}
    >
      {method === "code" && (
        <p className="auth-caption">کد ارسال‌شده به {phone} را وارد کنید.</p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            if (!/^09\d{9}$/.test(phone))
              throw new Error("شماره موبایل معتبر وارد کنید.");
            if (method === "phone") {
              await send();
              return;
            }
            const result =
              method === "code"
                ? await call("/auth/otp/panel/verify", { phone, code, role })
                : await call("/auth/password-entry", { phone, password,role });
            if (result.needsRegistration) {
              onRegister(phone, result.signupToken,password);
              return;
            }
            await onToken(result.token);
          });
        }}
      >
        {method !== "code" ? (
          <label className="auth-phone-field">
            <span className="auth-field-label">شماره موبایل</span>
            <svg
              className="auth-phone-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11.2 19a19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.4 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.6 1.9Z" />
            </svg>
            <input
              ref={phoneInput}
              type="tel"
              dir="ltr"
              inputMode="numeric"
              autoComplete="tel"
              value={phone}
              maxLength={11}
              required
              pattern="09[0-9]{9}"
              placeholder="09xxxxxxxxx"
              onChange={(e) =>
                setPhone(asciiDigits(e.target.value).slice(0, 11))
              }
            />
          </label>
        ) : (
          <label>
            کد تأیید
            <input
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) =>
                setCode(asciiDigits(e.target.value).slice(0, 12))
              }
              minLength={4}
              maxLength={12}
              required
              autoFocus
            />
          </label>
        )}
        {method === "password" && (
          <label>
            رمز عبور
            <div className="auth-password">
              <input
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-pressed={show}
              >
                {show ? "پنهان" : "نمایش"}
              </button>
            </div>
          </label>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="auth-submit" disabled={busy}>
          {busy
            ? "در حال بررسی…"
            : method === "phone"
              ? "دریافت کد تأیید"
              : method === "password"
                ? "ورود به حساب"
                : "تأیید کد و ورود"}
        </button>
        {method === "code" ? (
          <>
            {hasPassword&&<button type="button" className="auth-link" disabled={busy} onClick={()=>{setMethod('password');setError('');}}>ورود با رمز عبور</button>}
            <button
              className="auth-link"
              type="button"
              disabled={busy || seconds > 0}
              onClick={() => void run(send)}
            >
              {seconds
                ? `ارسال مجدد پس از ${seconds} ثانیه`
                : "ارسال دوباره کد"}
            </button>
            <button
              className="auth-link"
              type="button"
              disabled={busy}
              onClick={() => {
                setMethod("phone");
                setError("");
              }}
            >
              اصلاح شماره یا تغییر روش ورود
            </button>
          </>
        ) : (
          <div className="auth-secondary-actions">
            {(hasPassword||method==='password')&&<button
              className="auth-link"
              type="button"
              disabled={busy}
              onClick={() => {
                if(method === "password") {void run(send);return;}
                setMethod("password");
                setError("");
              }}
            >
              {method === "password" ? "ورود با کد تأیید" : "ورود با رمز عبور"}
            </button>}
            <button
              className="auth-link"
              type="button"
              disabled={busy}
              onClick={() => {
                setMethod("phone");
                setPassword("");
                setError("");
                if (/^09\d{9}$/.test(phone)) void run(send);
                else phoneInput.current?.focus();
              }}
            >
              فراموشی رمز عبور
            </button>
          </div>
        )}
      </form>
    </AuthShell>
  );
}
