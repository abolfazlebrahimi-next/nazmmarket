# API اعلان‌های نظرآباد شاپ

## معماری و تضمین‌ها

این ماژول از وضعیت‌ها و `order_events` موجود استفاده می‌کند؛ وضعیت سفارش، پیامک، پرداخت یا کیف پول را تغییر نمی‌دهد. کارگر هر ۳ ثانیه رویدادهای commit‌شده را می‌خواند، برای صاحب سفارش campaign یکتا می‌سازد، سپس صندوق حساب‌ها و ارسال هر دستگاه را جداگانه صف‌بندی می‌کند. هیچ درخواست به FCM در تراکنش سفارش اجرا نمی‌شود. رویدادهای قبل از اولین نصب، baseline می‌شوند تا اعلان قدیمی انبوه ارسال نشود.

- وضعیت ۲ توسط فروشنده: «سفارش شما تأیید شد»
- وضعیت ۰ توسط فروشنده: «سفارش شما لغو شد»
- وضعیت ۴ توسط پیک: «سفارشت تو راهه!»
- وضعیت ۵ توسط پیک/فروشنده/مدیر: «سفارش شما تحویل داده شد»

متن کامل دقیق در `backend/notifications-domain.js` است. هر رویداد یک receipt مستقل دارد، بنابراین ترتیب commit تراکنش‌ها باعث حذف رویداد نمی‌شود. مقصد رویداد سفارش `{type:"order",orderId:"NM-…"}` است؛ صفحه جزئیات از API فعلی و کنترل مالکیت موجود استفاده می‌کند.

ارسال با FCM HTTP v1 و OAuth از `google-auth-library` انجام می‌شود، نه کلید legacy. `sent/accepted` فقط پذیرش FCM است، نه رسید گوشی. ارسال at-least-once است؛ crash یا timeout بعد از پذیرش می‌تواند ارسال تکراری ایجاد کند. tag و collapse و شناسه ثابت اعلان برای کاهش تکرار هستند؛ تضمین exactly-once وجود ندارد.

## احراز هویت

همه مسیرهای کاربر نیازمند `Authorization: Bearer <existing-session-token>` هستند. هدر `X-Notification-Role: customer|seller|courier` نوع نشست را تعیین می‌کند (پیش‌فرض customer). `user_id` ارسالی هیچ اختیاری ندارد؛ مالک از نشست واقعی استخراج می‌شود. مسیرهای مدیر فقط نشست مدیر فعلی را قبول می‌کنند. پاسخ‌های کاربر `Cache-Control: no-store` دارند.

## دستگاه‌ها

`POST /api/notifications/devices/register`

```json
{"deviceId":"native-installation-id-1234","deviceSecret":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","token":"FCM_TOKEN_FROM_ANDROID_DEVICE"}
```

- `deviceId`: ۱۶ تا ۱۲۸ نویسه ASCII حرف/عدد/`:_-`، پایدار برای همان نصب.
- `deviceSecret`: مقدار تصادفی خصوصی ۳۲ بایت به صورت ۶۴ رقم hex کوچک؛ فقط در فضای خصوصی اپ. این مقدار نمونه، فقط برای نمایش قالب است؛ در اپ واقعی استفاده نشود.
- token: ۲۰ تا ۴۰۹۶ نویسه بدون فاصله.
- یک حساب چند دستگاه دارد؛ یک نصب در هر لحظه به یک حساب/نقش متصل است. login جدید همان نصب را جابه‌جا می‌کند. برای چند APK مستقل، هویت نصب باید مستقل باشد.
- refresh: همین endpoint با هویت نصب و token جدید. سرور توکن قبلی همان نصب را جایگزین می‌کند. token مشترک بین دو deviceId رد می‌شود.
- secret دستگاه فقط به صورت hash در DB ذخیره می‌شود؛ token برای ارسال در DB خصوصی قرار می‌گیرد. این موارد را در log یا ابزار analytics ثبت نکنید.
- `POST /api/notifications/devices/unregister` با `{deviceId}` اتصال همان نشست/مالک را غیرفعال می‌کند؛ idempotent است.
- logoutهای موجود مشتری/فروشنده/پیک، با قفل همان نشست، دستگاه‌ها را غیرفعال و نشست را revoke می‌کنند. ثبت همزمان با logout دوباره نشست را داخل تراکنش کنترل می‌کند. پیام قبلاً پذیرفته‌شده یا درحال ارسال ممکن است پس از logout هم از Android دیده شود؛ کلیک آن بدون مالکیت هیچ جزئیاتی نمایش نمی‌دهد.

## صندوق مستقل از مجوز پوش

| درخواست | پاسخ/رفتار |
|---|---|
| `GET /api/notifications?before=123` | `{items:[…],nextBefore:string|null}`؛ ۳۰ مورد جدیدتر، cursor نزولی |
| `GET /api/notifications/unread-count` | `{count:3}` |
| `GET /api/notifications/:id` | `{item:…}` فقط برای مالک؛ برای resolve کلیک بومی |
| `PATCH /api/notifications/:id/read` | `{ok:true}`؛ فقط رکورد مالک را تغییر می‌دهد |
| `POST /api/notifications/read-all` | `{ok:true}` فقط همان حساب/نقش |

آیتم: `id,title,body,imageUrl,target,readAt,createdAt`. زمان‌ها epoch milliseconds هستند؛ idها string. مقصد فقط `home,orders,order,wallet,support` مجاز است، نه URL دلخواه. صفحه مشتری برای order، جزئیات همان سفارش را باز می‌کند؛ پنل فروشنده/پیک به بخش سفارش‌های خود می‌روند. اعلان‌های عملیاتی قبلی پیک حفظ شده‌اند و مرکز پوش جداگانه است.

## مدیریت

`POST /api/admin/notifications/send`

```json
{
  "requestId":"a-unique-campaign-key-1234",
  "title":"عنوان اعلان",
  "body":"متن فارسی اعلان",
  "imageUrl":"",
  "target":{"type":"home"},
  "audience":{"type":"selected","recipients":[{"role":"customer","id":7}]},
  "confirmBroadcast":false
}
```

- پاسخ ۲۰۲: `{id,state:"queued",test:false}`؛ ثبت صف به معنی ارسال فوری/تحویل نیست.
- audience.type: `all|customer|seller|courier|selected`؛ selected بین ۱ تا ۱۰۰۰ حساب، موارد تکراری حذف می‌شوند. شناسه ناموجود صندوق دریافت نمی‌کند.
- برای هر مخاطب غیرselected، `confirmBroadcast:true` لازم است. UI برای همه ارسال‌های عادی بازبینی نهایی دارد.
- title حداکثر ۱۲۰، body حداکثر ۱۰۰۰ نویسه؛ تصویر اختیاری HTTPS. نشانی تصویر باید عمومی و قابل دریافت توسط FCM/گوشی باشد؛ URL خصوصی/امضاشده حساس وارد نکنید.
- `scheduledAt`: ISO8601 دارای timezone، حداکثر ۳۶۶ روز آینده؛ حذف = فوری. سرور در زمان رسیدن موعد، حساب‌ها را صفحه‌به‌صفحه انتخاب می‌کند؛ شمارش UI snapshot قطعی نیست. حساب‌های جدید طی fanout ممکن است شامل شوند.
- requestId: ۱۶ تا ۱۰۰ حرف/عدد/`_-`، برای همان محتوای ارسال ثابت نگه دارید؛ ارسال مجدد همان کلید id قبلی می‌دهد. تغییر payload با کلید قبلی ۴۰۹ می‌دهد.
- `POST /api/admin/notifications/test`: همان قالب، فقط selected با ۱ تا ۵ حساب؛ فوری، دارای صندوق واقعی و ارسال واقعی؛ حالت ساختگی نیست.
- `GET /api/admin/notifications/recipients?q=…&role=…`: جست‌وجوی نام/موبایل حداقل ۲ نویسه، حداکثر ۳۰ نتیجه برای هر نقش.
- `POST /api/admin/notifications/audience-count`: `{audience}` → `{count}`.
- `GET /api/admin/notifications/history?before=…`: ۳۰ campaign، فرستنده، زمان‌ها، مخاطب، مقصد و تعداد inbox، accepted،failed،pending،skipped. اعداد ارسال به تفکیک دستگاه‌اند، نه نفر.
- `POST /api/admin/notifications/:id/retry`: فقط پس از fanout کامل. صف‌گذاری موارد failed/skipped و دستگاه‌های فعال جدید؛ sent دوباره ارسال نمی‌شود. صندوق تکراری نمی‌سازد. retry در `push_audit` append می‌شود؛ actor اولیه در campaign باقی می‌ماند.

## صف و محدودیت‌ها

جداول افزایشی: `push_devices,push_campaigns,push_inbox,push_deliveries,push_event_receipts,push_metadata,push_rate_limits,push_audit`. MySQL 8 و InnoDB با `FOR UPDATE SKIP LOCKED` لازم است. worker چند نمونه‌ای با قفل و lease ۱۲۰ ثانیه‌ای قابل اجراست. هر pass تا ۱۰ صفحه fanout و ۲۵ ارسال؛ ظرفیت اولیه محدود و قابل اندازه‌گیری است، نه ادعای broadcast همزمان نامحدود.

پنج تلاش با backoff از ۳۰ ثانیه و jitter؛ `UNREGISTERED` همان token hash را غیرفعال می‌کند، نه token تازه جایگزین‌شده. `INVALID_ARGUMENT/SENDER_ID_MISMATCH` terminal هستند. موارد موقت و timeout retry می‌شوند. دستگاه بدون اتصال یا با token قدیمی skipped می‌شود. پیش از ارسال، اعتبار همان نشست و فعال‌بودن حساب فروشنده/پیک هم کنترل می‌شود؛ نشست حذف‌شده در بازنشانی رمز یا خروج از دستگاه‌های دیگر، اتصال قبلی را غیرفعال می‌کند. پس از تغییر token، کاربر صندوق را دارد؛ برای بازفرستادن campaign قدیمی روی دستگاه تازه، retry مدیر لازم است.

Rate limit پایدار DB: device register ۶۰/ساعت/حساب، unregister ۱۲۰/دقیقه، inbox ۱۸۰/دقیقه، admin عمومی ۱۸۰/دقیقه، send و retry هرکدام ۲۰/ساعت، test ۳۰/ساعت. لایه reverse proxy هم برای IP محدودیت داشته باشد.

خطاها: ۴۰۰ اعتبارسنجی، ۴۰۱ نشست، ۴۰۳ secret/مجوز، ۴۰۴ اعلان غیرقابل‌دسترسی، ۴۰۹ تعارض/آماده‌نبودن، ۴۲۹ محدودیت. پیام ساخت‌یافته `{error:{code,message}}` است؛ هیچ خطای خام SQL یا credential به کاربر نشان داده نمی‌شود.

قرارداد ماشینی: `notifications.openapi.json`. راه‌اندازی: `PUSH_PRODUCTION_SETUP.md`؛ اندروید: `ANDROID_INTEGRATION.md`؛ وضعیت تست: `NOTIFICATION_TEST_REPORT.md`.
