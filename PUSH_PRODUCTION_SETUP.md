# راه‌اندازی Production پوش

## ۱. پیش‌نیاز و نسخه پشتیبان

Node.js 22.5+، MySQL **8** با InnoDB و دسترسی ایجاد جدول، HTTPS برای چهار پنل و API محلی همان سرور. پیش از deploy از DB و نسخه فعلی اپ backup بگیرید. نصب dependencies از lockfile: `cd backend && npm ci`. برای اجراهای production از service manager موجود استفاده کنید. این قابلیت تغییری در تعرفه، پرداخت، کیف پول و تنظیمات runtime پیامک نمی‌دهد.

فایل نمونه `backend/.env.example` بدون کلید واقعی است؛ مقادیر SMS و secretهای موجود را در محیط واقعی خود حفظ کنید، فایل runtime را با نمونه خالی جایگزین نکنید. مقادیر نمونه حساس قدیمی از example حذف شده‌اند؛ اگر قبلاً به اشتراک گذاشته‌اید از پنل سرویس مربوط rotate کنید. هیچ کلید جدیدی در چت/گیت قرار ندهید.

## ۲. Firebase

1. پروژه Firebase و Android app با package واقعی اپ بسازید. Cloud Messaging API (HTTP v1) را در Google Cloud فعال کنید.
2. service account حداقل دارای مجوز `cloudmessaging.messages.create` (نقش استاندارد Firebase Cloud Messaging API Admin) باشد. ترجیح با workload identity/ADC محیط میزبانی است.
3. اگر JSON لازم دارید آن را **خارج از repository، public، uploads و frontend dist** قرار دهید؛ فقط کاربر سرویس backend اجازه خواندن داشته باشد، مثلاً mode 0600. مسیر فایل را در secret manager/محیط سرویس بدهید، نه محتوا را در فایل VITE.
4. متغیرهای server-only:

```dotenv
PUSH_FCM_ENABLED=true
FIREBASE_PROJECT_ID=your-firebase-project-id
GOOGLE_APPLICATION_CREDENTIALS=/secure/outside-webroot/firebase-service-account.json
NOTIFICATION_WORKER_DISABLED=false
```

برای workload identity متغیر GOOGLE_APPLICATION_CREDENTIALS ممکن است لازم نباشد. پروژه token Android باید با پروژه سرور یکی باشد. Android فایل google-services.json خود را دارد؛ service-account JSON را در APK نگذارید.

سرور باید خروجی HTTPS به FCM و endpointهای OAuth Google داشته باشد. در محیط اجرای این تغییر، دسترسی شبکه به Google و credential واقعی در دسترس نبوده؛ تماس واقعی FCM آزمایش نشده است.

## ۳. Migration و worker

`backend/migrations/notifications.sql` فقط جدول جدید می‌سازد. startup معمولی `node index.js`، پس از ساخت جدول‌های اصلی، migration و baseline رویدادهای قدیمی را اجرا می‌کند؛ سپس worker را شروع می‌کند. **فقط اجرای SQL کافی نیست**: مرحله baseline داخل `notifications-schema.js` است و startup باید پیش از فعال‌کردن worker انجام شود. migration idempotent است، baseline یک‌بار تحت قفل انجام می‌شود.

در زمان اولین نصب یک maintenance window کوتاه برای baseline توصیه می‌شود؛ رویدادهایی که تا snapshot اولین baseline موجود باشند تاریخی محسوب می‌شوند. خرابی migration باعث عدم startup می‌شود؛ این متفاوت از قطع FCM در زمان اجرای سفارش است. بعد از راه‌اندازی، قطع FCM سفارش را fail نمی‌کند.

- `PUSH_FCM_ENABLED=false`: صندوق و پردازش رویدادها برقرار، ارسال دستگاه متوقف؛ برای rollout مرحله‌ای مناسب.
- `NOTIFICATION_WORKER_DISABLED=true`: تمام پردازش رویداد/fanout/dispatch در آن process غیرفعال؛ API ثبت درخواست کار می‌کند، صف منتظر worker می‌ماند.
- برای چند replica از MySQL 8 مشترک استفاده کنید؛ lease و SKIP LOCKED ارسال همزمان یک کار را محدود می‌کنند. تراکنش ارسال هیچ تماس شبکه‌ای داخل lock ندارد.
- backlog و زمان‌بندی باید با زمان UTC سرور/NTP هماهنگ باشد. scheduledAt از UI زمان محلی مرورگر به ISO تبدیل می‌شود.

## ۴. وب و مسیردهی

هر چهار پنل درخواست‌ها را با `/api` محلی می‌فرستند. buildها را در vhost مربوط deploy کنید، proxy `/api/` به backend همان سرور روی 4000 بدهید. push روی Git خودبه‌خود deploy نیست و دامنه production به کامپیوتر شخصی شما متصل نمی‌شود. نمونه تنظیم موجود deployment پروژه را حفظ کنید؛ برای این قابلیت هیچ localhost در JavaScript اضافه نشده است.

```sh
# داخل هر یک از frontend،seller-frontend،courier-frontend،admin-frontend
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build
```

هر `dist/` در ریشه vhost خودش قرار گیرد، نه همه روی یک مسیر. fallback SPA حفظ شود. فایل secret و OpenAPI را بدون کنترل دسترسی لازم کنار uploads نگذارید. برای API اعلان‌ها caching proxy را خاموش نگه دارید، هدر Authorization و X-Notification-Role را عبور دهید. CORS فقط originهای مجاز پروژه و development مجاز موجود را قبول می‌کند.

## ۵. rollout و تست

1. ابتدا FCM خاموش، migrate/start؛ ورود مدیر → «مدیریت اعلان‌ها» → انتخاب یک حساب آزمایشی. ثبت campaign و صندوق را کنترل کنید.
2. APK را طبق ANDROID_INTEGRATION.md بسازید؛ دستگاه را login کنید. در DB فقط با ابزار محدود بررسی کنید binding فعال است؛ token/secret را در خروجی گزارش منتشر نکنید.
3. FCM را فعال و سرویس را restart کنید؛ اعلان تست واقعی به ۱ حساب بفرستید. پذیرش FCM و نمایش/کلیک گوشی را جداگانه ثبت کنید.
4. چهار وضعیت واقعی سفارش را با حساب‌های آزمایشی طی کنید؛ جزئیات سفارش صاحب آن باز شود. دوباره submit/refresh نباید campaign همان event را تکرار کند.
5. logout، token refresh، دو دستگاه، قطع شبکه، deny permission و recipientهای هر نقش را آزمایش کنید. سپس broadcast محدود و در نهایت عمومی.

تست واقعی SQL فقط روی DB جدا با پسوند `_test`:

```sh
cd backend
MYSQL_DATABASE=nazmarket_push_test RUN_PUSH_MYSQL_TESTS=1 node --test test/notifications-mysql.test.js
```

برای این دستور DB آزمایشی را جدا بسازید؛ روی production و همزمان با تست یکپارچه سفارش اجرا نشود. transport در تست SQL stub است؛ این تست عمداً به گوشی یا FCM واقعی ارسال نمی‌کند. تست‌های واحد/HTTP: `node --test test/notifications.test.js test/notifications-api.test.js`.

## ۶. پایش، عیب‌یابی و نگهداری

داشبورد تاریخچه تعداد صندوق/accepted/failed/pending/skipped و actor را نشان می‌دهد. جزئیات خطای کدبندی‌شده در `push_deliveries.error_code` است؛ token را از DB به تیکت عمومی کپی نکنید.

- pending زیاد: worker و env، ساعت scheduled_at، MySQL locks و خروجی HTTPS بررسی شود.
- UNREGISTERED: توکن قدیمی غیرفعال؛ اپ دوباره getToken/register کند.
- SENDER_ID_MISMATCH: پروژه Android/سرور ناسازگار؛ ابتدا اصلاح، بعد retry.
- INVALID_ARGUMENT: قالب/طول payload و اعتبار token بررسی؛ بدون اصلاح retry مکرر نکنید.
- خطای auth/config: مجوز service account/ADC و Cloud Messaging API بررسی؛ کلیدها را به frontend منتقل نکنید.
- accepted بدون نمایش: permission/channel، background restrictions، package/project، manifest click_action و وضعیت اپ را روی گوشی بررسی کنید؛ accepted رسید تحویل نیست.
- سفارش‌های درست ولی صندوق جدید نیست: worker، baseline و event receipts را بررسی؛ تاریخی‌ها عمداً ارسال نمی‌شوند.

Retry مدیر فقط موارد ارسال‌نشده/دستگاه‌های فعال جدید را صف می‌کند و در push_audit ثبت می‌شود. سقف خودکار پنج تلاش است. افزایش ظرفیت/retention نیازمند اندازه‌گیری حجم و سیاست پشتیبان‌گیری است. حذف خودکار صندوق/دستگاه/receipt فعلاً پیاده نشده؛ **receipt را حذف نکنید** چون رویداد قدیمی دوباره پردازش می‌شود. برای retention، ابتدا event و receipt و campaignهای متناظر را با برنامه هماهنگ آرشیو کنید. DB backups شامل داده شخصی/token هستند و باید محدود و محافظت‌شده باشند.

## ۷. بازگشت امن

برای قطع ارسال `PUSH_FCM_ENABLED=false` و restart کافی است؛ سفارش و صندوق فعال می‌مانند. برای توقف کامل worker فلگ مربوط را true کنید. نسخه کد قبلی را می‌توان برگرداند و جدول‌های افزایشی را دست‌نخورده نگه داشت؛ جدول را هنگام rollback حذف نکنید. credential JSON را طبق روند مستقل secret rotation نگهداری/تعویض کنید.
