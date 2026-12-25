# گزارش پیاده‌سازی و آزمون اعلان‌ها — ۲۰۲۶-۱۲-۰۴

## وضعیت تحویل

کد سرور واقعی FCM HTTP v1، صف پایدار MySQL، صندوق مستقل از پوش، UI مشتری/فروشنده/پیک، صفحه مستقل مدیریت و مستندات/قرارداد اندروید اضافه شد. این تحویل **به معنی استقرار روی دامنه واقعی، APK کامپایل‌شده یا تأیید دریافت گوشی نیست**.

## آزمون‌های اجراشده

| آزمون | نتیجه |
|---|---|
| `node --test backend/test/notifications*.test.js` | ۱۳ مورد؛ ۱۲ موفق، ۱ skipped (MySQL واقعی) |
| `node --test backend/test/*.test.js` | ۱۷۶ مورد؛ ۱۷۰ موفق، ۴ ناموفق از قبل، ۲ skipped |
| TypeScript چهار پنل با `tsc --noEmit` | موفق |
| Vite production build چهار پنل | موفق |
| Syntax check ماژول‌های جدید backend | موفق |
| Mobile admin smoke در Chromium، عرض ۳۹۰ | موفق؛ بازکردن منو/مدیریت اعلان‌ها، پیش‌نمایش RTL، جست‌وجو/انتخاب مخاطب، درخواست تست، پیام موفقیت؛ بدون خطای page یا overflow افقی |
| `git diff --check` برای source | موفق |

تست مرورگر با API intercept‌شده اجرا شد؛ نه ارسال FCM و نه MySQL واقعی را ثابت نمی‌کند. اولین اجرای Chromium به خاطر مسیر کتابخانه‌های سیستمی موجود اجرا نشد؛ با LD_LIBRARY_PATH کتابخانه‌های محلی اجرا شد. mock اولیه dashboard هم به آرایه‌های گزارش نیاز داشت و اصلاح شد؛ خروجی نهایی smoke موفق بود.

## پوشش ۱۲ تست خودکار جدید

فایل‌ها: `backend/test/notifications.test.js` و `notifications-api.test.js`.

- نگاشت actor/status واقعی و متن دقیق فارسی، نادیده‌گرفتن رویدادهای نامرتبط.
- اعتبارسنجی عنوان/متن/مخاطب/تصویر و جلوگیری از مقصد URL دلخواه.
- idempotency ارسال فوری با زمان متفاوت، تعارض payload و حذف تکرار مخاطب.
- تبدیل event به اعلان فقط یک‌بار و ارسال به user_id واقعی سفارش.
- fanout همه سه نقش و ساخت صندوق حتی بدون مجوز پوش.
- چند دستگاه یک حساب، refresh یک دستگاه، منع تصاحب با حدس deviceId، جابه‌جایی همان نصب با secret معتبر.
- logout اتمیک با قفل نشست و unbind همان نقش/نشست.
- پذیرش provider، UNREGISTERED و غیرفعال‌کردن همان token، retry موقت، سقف تلاش و skip دستگاه غیرفعال یا نشست revoke‌شده.
- bridge اختیاری و غیرفعال در origin نامعتبر/مرورگر عادی، کنترل قالب device/click.
- احراز هویت API، نادیده‌گرفتن user_id جعلی، unregister غیرمالک بی‌اثر.
- inbox/click/unread/read/read-all با مالکیت حساب.
- admin-only send، تأیید broadcast، ارسال تست واقعی به selected و تکرار امن requestId.

در این تست‌ها DB/transport با stub کنترل‌شده جایگزین شده‌اند؛ جداول و صف production ساختگی نیستند و کد اجرا از MySQL و FCM واقعی استفاده می‌کند.

## اصلاحات حین تست

- بارگذاری `express-async-errors` به ابتدای app منتقل شد: در غیر این صورت router جدیدِ بارگذاری‌شده زودتر، خطاهای async را به error handler نمی‌رساند. بعد از اصلاح، ۴۰۱/۴۰۰/۴۰۹ بدون hang برمی‌گردند.
- register و logout روی نشست واقعی قفل مشترک دارند تا اتصال همزمان بعد از revoke فعال نماند.
- unregister علاوه بر نقش/حساب به همان session hash محدود است؛ cleanup نشست قبلی، نشست جدید همان حساب را قطع نمی‌کند.
- bridge دیرآماده‌شده Android هم در رویداد token شناسایی می‌شود؛ برای شروع WebView زودتر از Firebase مناسب است.
- retry مدیر audit افزایشی دارد، نه overwrite آخرین فرستنده.

## چهار شکست پیشین، دست‌نخورده در این کار

برای اطمینان، فایل‌های نسخه HEAD قبل از اعلان‌ها (`a5d4c91`) در مسیر موقت جدا از working tree با dependencies فعلی اجرا شدند؛ همان چهار شکست بازتولید شد:

1. `delivery.test.js`: انتظار بازه ۵۰–۸۰ هزار برای normal delivery با تعرفه موجود ناسازگار است.
2. `delivery.test.js`: انتظار سقف ۱۰۰ هزار rain/snow با خروجی ۱۴۰ هزار موجود ناسازگار است.
3. `security.test.js`: تست منع تغییر metadata کالا، ۵۰۰ به جای ۴۰۰ انتظارگرفته‌شده دارد.
4. `security.test.js`: تست منع حذف کالا، ۵۰۰ به جای ۴۰۳ انتظارگرفته‌شده دارد.

تعرفه و منطق/تست این موارد در قابلیت اعلان تغییر داده نشدند. گزارش سبز کامل برای کل پروژه ادعا نمی‌شود.

## اجرا نشده / نیازمند تأیید عملیاتی

- **MySQL 8 واقعی:** سرویس MySQL آزمایشی در این محیط در دسترس نبود. تست opt-in در `notifications-mysql.test.js` نوشته شده؛ migration دوباره، چند دستگاه، refresh/logout، event dedup، fanout تک/همه، ثبت پذیرش transport و inbox را روی DB واقعی آزمایشی می‌سنجد. این تست هنوز اجرا نشده؛ قبل از production الزامی است. همزمان با integration suite سفارش اجرا نشود.
- **FCM/OAuth واقعی و گوشی:** service account و Android token واقعی در اختیار این اجرا نبود، شبکه محیط هم به Google دسترسی ندارد. پاسخ HTTP ۲۰۲ ما، پذیرش FCM و نمایش گوشی سه چیز متفاوت‌اند؛ هیچ‌کدام با دیگری معادل نیست.
- **Android compile/device test:** Java reference پروژه کامل Android نیست؛ باید با package، Activity، آیکون، Gradle و google-services.json واقعی ادغام و روی Android 12/13+ تست شود. foreground image در reference ساده native پیاده نشده (متن نمایش داده می‌شود؛ صندوق وب تصویر دارد).
- **بار همزمان/طولانی، crash recovery با kill واقعی worker، broadcast بزرگ، مصرف منابع و retention:** تست load عملی نشده. throughput اولیه محدود است؛ راهنمای setup توضیح دارد.
- **چهار transition واقعی از UI و transaction MySQL تا گوشی:** نیازمند staging با حساب فروشنده/پیک/مشتری، APK و Firebase است؛ تست واحد event mapping جای آن را نمی‌گیرد.

## هشدارهای build/dependency

Vite درباره chunk بزرگ seller/courier هشدار دارد؛ build ناموفق نیست. dependency احراز OAuth دقیقاً `google-auth-library@9.15.1` است؛ تلاش اولیه firebase-admin به علت dependency ناسازگار با Node22 کنار گذاشته و حذف شد. هیچ credential FCM در source یا dist قرار نگرفت. فایل runtime `.env` موجود تغییر داده نشد؛ example حساس قبلی پاک‌سازی شد. رازهای قدیمی منتشرشده باید خارج از این تغییر rotate شوند.

## گیت انتشار

۱) اجرای موفق MySQL opt-in روی DB جدا؛ ۲) تست واقعی Firebase تک‌حساب؛ ۳) Android permission/background/cold tap/logout/multi-device؛ ۴) چهار وضعیت واقعی سفارش و دسترسی صاحب سفارش؛ ۵) rollout محدود و مشاهده backlog؛ ۶) سپس broadcast عمومی. راهنما: `PUSH_PRODUCTION_SETUP.md` و `ANDROID_INTEGRATION.md`.
