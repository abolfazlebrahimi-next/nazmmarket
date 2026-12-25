import type { ReactNode } from "react";
import "./authShell.css";
export default function AuthShell({
  children,
  roleLabel,
  minimal = false,
}: {
  children: ReactNode;
  roleLabel: string;
  minimal?: boolean;
}) {
  return (
    <main
      className={`naz-auth${minimal ? " naz-auth--minimal" : ""}`}
      dir="rtl"
      aria-label={roleLabel}
    >
      <div className="naz-auth-layout">
        <aside className="naz-auth-story">
          <div>
            <img src="/branding/nazarabad-shop-logo.png" alt="" />
            <h2>نظرآباد شاپ</h2>
            <p>سوپرمارکت و هایپرمارکت‌های شهر، تا ۴۵ دقیقه دم در خانه‌ی شما.</p>
            <ul>
              <li>ورود سریع و امن با شماره موبایل</li>
              <li>ساخت حساب در چند قدم کوتاه</li>
              <li>ثبت سفارش از فروشگاه‌های محلی</li>
            </ul>
          </div>
          <small>
            اطلاعات ورودت فقط برای امن نگه‌داشتن حساب استفاده می‌شود.
          </small>
        </aside>
        <section className="naz-auth-content">
          <div className="naz-auth-brand">
            <img src="/branding/nazarabad-shop-logo.png" alt="" />
            <strong>نظرآباد شاپ</strong>
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}
