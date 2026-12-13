# اتصال فرانت‌ها به بک‌اند سرور

آدرس پیش‌فرض مشترک سایت مشتری، مدیریت، فروشنده و سفیر:

```text
https://37.152.188.177/api
```

تنظیم عمومی در `shared/backendUrl.mjs` است. تمام درخواست‌های Node API، از جمله ورود، سفارش، سلامت سرور، عکس پروفایل خصوصی و دریافت مدارک مدیر، این مقصد را استفاده می‌کنند. عکس‌های عمومی `/api/uploads/...` در پاسخ‌ها نیز به آدرس همین بک‌اند تبدیل می‌شوند؛ لوگو و فونت محلی و سرویس‌های نقشه مستقل باقی می‌مانند.

## اجرا و انتشار

نسخهٔ جدید را دریافت و فرانت موردنظر را دوباره راه‌اندازی کنید. برای خروجی production، در هر یک از پوشه‌های `frontend`، `admin-frontend`، `seller-frontend` و `courier-frontend` اجرا کنید:

```sh
npm ci
npm run build
```

محتوای پوشهٔ `dist` هر فرانت را در میزبان همان سایت منتشر کنید. تغییر سورس بدون بیلد مجدد، فایل‌های منتشرشدهٔ قبلی را تغییر نمی‌دهد.

## تغییر مقصد در آینده

در فایل `.env.local` هر فرانت (نه فایل محیط بک‌اند) می‌توان پیش‌فرض را بازنویسی کرد:

```dotenv
VITE_API_URL=https://37.152.188.177/api/
```

اسلش انتهایی حذف می‌شود تا مسیرها مانند `/api//orders` نشوند. برای استفادهٔ مجدد از proxy توسعه یا هم‌مبدأ:

```dotenv
VITE_API_URL=/api
```

متغیرهای `VITE_` عمومی و بخشی از بیلد مرورگر هستند؛ رمز دیتابیس، کلید SMS یا توکن را در آن‌ها قرار ندهید. بعد از هر تغییر، dev server را ری‌استارت یا production را دوباره بیلد کنید. تنظیم قدیمی `VITE_API_URL` در محیط شما از پیش‌فرض جدید اولویت بالاتری دارد.

## الزامات سرور

- `GET https://37.152.188.177/api/health` باید JSON سلامت برگرداند.
- گواهی HTTPS باید از دید مرورگر معتبر و شامل همین IP باشد. صرف باز بودن ۴۴۳ کافی نیست؛ بررسی TLS را غیرفعال نکنید. استفاده از دامنه با گواهی معتبر نیز ممکن است.
- برای اتصال cross-origin، پاسخ preflight `OPTIONS` و درخواست اصلی باید CORS مبدأ فرانت، متد درخواست و هدرهای `Content-Type` و `Authorization` را مجاز کنند. تنظیم reverse proxy نیز نباید آن‌ها را حذف/مسدود کند.
- درخواست‌های `/api/...` روی Nginx باید با مسیر درست به بک‌اند برسند؛ `/api` را اشتباهی دوبار اضافه یا حذف نکنید.
- موفقیت health از محیط ابزار، به‌تنهایی CORS یا TLS تمام مرورگرهای کاربران را تضمین نمی‌کند.

## استثنا: لیست انتظار PHP

بخش Waitlist مدیریت سرویس جداگانه‌ای با مسیرهای `/v1/admin/...` و قرارداد ورود/refresh متفاوت دارد؛ این مسیرها در بک‌اند Node فعلی وجود ندارند. آن بخش عمداً با `VITE_WAITLIST_API_BASE_URL` مستقل باقی مانده است. برای انتقال آن نیز باید ابتدا سرویس PHP/مسیرهای سازگار روی مقصد جدید موجود باشند؛ تغییر URL به‌تنهایی کافی نیست.

## Temporary local testing

Development (`vite` / `npm run dev`) now defaults to relative `/api` for all
four panels. Each Vite server forwards it to `http://127.0.0.1:4000` (the
customer server uses the equivalent `localhost:4000`). Browser requests stay
same-origin, including on Arena previews. A nonempty `VITE_API_URL` explicitly
overrides this behavior: remove an old remote override, or set `VITE_API_URL=/api`.
Production builds without an override retain the deployed HTTPS API default.

Start an isolated local MySQL instance and configure an isolated test database
before starting `backend` with `npm run dev`. The API runs migrations on startup;
never point this test setup at the production database. Start the four panels
with `npm run dev` in their respective directories (ports 5173–5176).

The PHP waitlist is an explicit exception: in both development and production it
uses `VITE_WAITLIST_API_BASE_URL`, defaulting to `https://nazarabadshop.ir/api`.
Its `/v1/admin/...` routes are NOT implemented by the local Node API. Do not set
that variable to the Node `/api`; doing so returns 404. This section connects to
the live PHP service (including any edits/deletes you explicitly perform there).
Use a dedicated local PHP URL override only when a local PHP service exists.
After changing a Vite variable, restart development or rebuild the deployed panel.

Sandbox check: the local API startup currently fails with `ECONNREFUSED
127.0.0.1:3306`; there is no local MySQL server available. Frontend routing and
TypeScript tests pass, but end-to-end local testing is blocked until MySQL is
provided. No production database, SMS, or banking mutation was made.

### Waitlist development proxy update

The PHP upstream stays separate. In development the browser now uses
`/waitlist-api`, proxied by Vite to `VITE_WAITLIST_API_BASE_URL` (default PHP host),
not the Node `/api`. Production builds still use the PHP base directly and need
PHP CORS or an explicitly configured production reverse proxy. Restart the admin
dev server after pulling this change. Local edits/deletes still affect the
configured PHP service; this proxy does not create a local copy of waitlist data.
