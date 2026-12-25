# گزارش تغییرات ورود، آدرس و همراه سفیر

## موارد پیاده‌شده

### ورود و ثبت‌نام
- مشتری، فروشنده و پیک: مسیر اصلی دریافت OTP است، حتی برای شماره دارای حساب. «ورود با رمز عبور» گزینه دومِ حساب موجود است، نه مسیر خودکار.
- تشخیص داشتن رمز با endpoint موجود entry-method انجام می‌شود؛ خرابی آن نباید مسیر اصلی OTP را مسدود کند. در بازگشت مشتری از صفحه کد به رمز، همان شماره حفظ می‌شود.
- مدیر: فرم اولیه شماره موبایل → کد پیامکی؛ گزینه ورود با نام کاربری/رمز باقی مانده است. فقط شماره مدیر موجود در تنظیمات امنیتی پذیرفته می‌شود؛ ثبت‌نام عمومی مدیر اضافه نشده.
- مسیر جدید مدیر: POST `/api/admin/login/otp` با `{phone}`؛ سپس POST `/api/admin/login/verify` با `{challenge,code}`. توکن فقط بعد از مصرف موفق challenge یک‌بارمصرف ساخته می‌شود؛ cooldown، محدودیت تلاش، انقضا و اتصال به شماره فعلی از سرویس امنیتی موجود استفاده می‌کنند.
- سرویس‌دهنده SMS و کلیدهای محیط واقعی تغییر نکرده‌اند؛ ارسال از همان سرویس OTP تنظیم‌شده پروژه است. تحویل واقعی SMS در این اجرا تأیید نشده.

### آدرس
- فهرست آدرس‌ها: bottom sheet موبایل و پنجره دسکتاپ؛ کارت انتخاب‌شده، افزودن آدرس، ویرایش، حذف با تأیید و بازگشت.
- انتخاب موقعیت: نقشه تمام فضای قابل استفاده، جست‌وجوی کپسولی، نشانگر ثابت وسط، راهنمای حرکت نقشه، موقعیت من پایین نقشه و دکمه تأیید مستقل.
- حرکت نقشه و GPS فقط draft هستند؛ هیچ آدرسی خودکار ذخیره نمی‌شود. در زمان حرکت نقشه تأیید غیرفعال است تا مختصات قبل از حرکت ذخیره نشود.
- تأیید نقشه، فرم جزئیات را باز می‌کند. ذخیره نهایی بعد از تکمیل فرم انجام می‌شود؛ ویرایش همان شناسه را حفظ می‌کند. مسیر بازگشت به checkout یا خانه حفظ شده است.
- رنگ عملیاتی آبی برند نظرآباد شاپ حفظ شده؛ لوگو/رنگ نارنجی نمونه کپی نشده است. موتور فعلی پارسی‌مپ/MapLibre و محدوده ارسال مشتری تغییر نکرده‌اند.

### پنل پیک
- پنج کنترل پایین در موبایل و دسکتاپ: خانه، پیام‌ها، روشن/خاموش در مرکز، تسویه حساب، پشتیبانی.
- کلید وسط به PATCH واقعی availability وصل است؛ وضعیت صرفاً ظاهری نیست.
- خانه نقشه تمام‌صفحه با موقعیت سفیر، فروشگاه/مقصد، تنظیمات، تاریخچه، سفارش‌های پیشنهادی و سفر جاری است. پذیرش سفر به همین خانه نقشه‌محور برمی‌گردد.
- قبل از دریافت بسته، نقطه بعدی فروشگاه است؛ در وضعیت ۴، مقصد مشتری. فاصله Haversine با مختصات واقعی و برچسب «فاصله مستقیم تقریبی» و خط نقطه‌چین نمایش داده می‌شود؛ **این مسیر خیابانی یا مسافت رانندگی نیست**. مختصات نامعتبر، فاصله ساختگی تولید نمی‌کند.
- Google Maps، نشان و بلد از کنترل مسیریابی باز می‌شوند؛ مسافت خیابانی و راهنمای زنده در برنامه انتخاب‌شده است. بازشدن مستقیم اپ به نصب و تنظیمات گوشی بستگی دارد.
- پیام‌ها شامل همان صندوق اعلان پوش، شمارنده، تاریخ و خواندن، همراه با پیام‌های عملیاتی قبلی سفر/پشتیبانی است. bridge پوش یک نمونه پایدار دارد و با تعویض صفحه دوباره bind/unbind نمی‌شود.
- تسویه از کیف پول و مسیر برداشت موجود استفاده می‌کند؛ منطق ledger و پرداخت تغییر نکرده است.
- پشتیبانی فرم تیکت واقعی و دو شماره تماس دارد. ویجت Goftino موجود حفظ شده؛ FAB سفارشی اضافه نشده.

## بررسی اجراشده

- TypeScript و Vite production build هر چهار پنل: موفق.
- تست‌های هدفمند OTP مدیر/مشتری/پیک، اعلان، فاصله و آدرس: **۳۳ تست؛ ۳۲ موفق، ۱ skipped مربوط به MySQL**.
- تست مرورگر `scripts/test-address-courier-redesign.mjs`: موفق با API و سرویس نقشه شبیه‌سازی‌شده. پوشش: GPS بدون ذخیره، حرکت نقشه و تأیید مستقل، خانه نقشه پیک، پنج کنترل، درخواست آنلاین/آفلاین، سه لینک مسیریابی، صندوق پیام، تسویه، شماره تماس/تیکت، ورود پیش‌فرض OTP برای حساب موجود مشتری/پیک و گزینه رمز. عرض‌های ۳۹۰ و ۳۶۰، بدون overflow افقی یا خطای page در جریان اصلی.
- تست کامل backend: ۱۷۸ مورد، ۱۷۲ موفق، ۴ ناموفق، ۲ skipped. همان چهار شکست تعرفه و security موجود در گزارش اعلان قبلی باقی‌اند؛ این بخش‌ها در این تغییر دستکاری نشده‌اند.
- تست کامل frontend: ۱۳۰ مورد، ۱۱۵ موفق، ۱۵ ناموفق. مجموعه کامل سبز نیست: از جمله assertionهای ساختاری قدیمی برای «ورود مدیر فقط با رمز»، Dashboard قدیمی پیک و الزام استفاده از MobileNav قبلی، به‌علاوه تست‌های checkout/coverage/styles/startup/waitlist و موارد دیگر. موفقیت تست‌های هدفمند به معنی موفقیت این مجموعه کامل نیست. تست‌های مرتبط آدرس و امنیت OTP مدیر با قرارداد جدید به‌روز شده‌اند.

## اجرا نشده و مرز ادعا

MySQL واقعی، ارسال واقعی OTP، تماس واقعی پشتیبانی، تحویل/برداشت بانکی، سرویس نقشه زنده و اجرای لینک‌های مسیریاب روی Android/iOS در این اجرا تأیید نشده‌اند. تست مرورگر با HTTP mock بوده است؛ این موضوع در اسکریپت هم مشخص است. این تغییر deploy روی دامنه‌ها یا انتشار APK نیست. `/api` محلی و proxyهای فعلی دست‌نخورده باقی مانده‌اند.

## اجرای تست مرورگر

سرور Vite مشتری روی ۵۱۷۳ و پیک روی ۵۱۷۵، سپس:

```sh
CHROMIUM_PATH=/path/to/chromium node scripts/test-address-courier-redesign.mjs
```

در محیطی با کتابخانه‌های Chromium غیرسیستمی، LD_LIBRARY_PATH هم باید به مسیر کتابخانه‌های همان محیط اشاره کند. fixtureها فقط برای dev/test هستند و در build production منتشر نمی‌شوند.


## اصلاحات تکمیلی پنل پیک

- کارت مبلغ بالای نقشه و درخواست دوره‌ای wallet مربوط به آن حذف شد؛ تسویه و اطلاعات مالی فقط در صفحه واقعی کیف پول باقی است.
- منوی چرخ‌دنده شامل تنظیمات، سفارش‌های من، تاریخچه، تسویه، پیام‌ها، مدارک و پشتیبانی است. دکمه‌ها به صفحات موجود وصل‌اند؛ منو با انتخاب، کلیک بیرون و Escape بسته می‌شود.
- sidebar و هدر قدیمی از JSX حذف شدند؛ فقط هدر کوچک عنوان/بازگشت و منوی حساب در صفحات داخلی وجود دارد. کنترل‌های ثبت موقعیت دستی/نقشه به تنظیمات منتقل شدند.
- نوار پایین به ارتفاع پایه ۶۲ پیکسل، آیکون‌های ۲۰ و دکمه مرکزی ۴۲ پیکسل کوچک شد؛ safe-area و حداقل سطح لمس حفظ شد.
- نمونه Leaflet/MapLibre هنگام تغییر صفحه حفظ می‌شود؛ polling یکسان دیگر نشانگرها را از نو نمی‌سازد و ورود سفارش جدید دوربین را جابه‌جا نمی‌کند. بازگرداندن دوربین فقط با درخواست موقعیت من است.
- برای بازگشت از پس‌زمینه، pageshow و resize/visualViewport، invalidate/resize/repaint بدون نابودکردن نقشه اجرا می‌شود؛ resize با ابعاد صفر نادیده گرفته می‌شود. context loss پیام و مسیر بازیابی دارد.
- TypeScript و build پیک موفق؛ تست مرورگر با HTTP mock، حذف کارت مبلغ/منوی قدیمی، بازشدن سفارش‌ها از منو، حفظ همان canvas در تعویض صفحه و ثابت‌ماندن دوربین بعد از سفارش جدید را هم کنترل می‌کند. تست واحد فاصله موفق است. رفتار واقعی WebGL/Safari روی گوشی کاربر و دسترسی زنده سرویس نقشه در این محیط تأیید نشده‌اند.

## Responsive notification centers (all panels)
- Customer, seller and courier notification dialogs now portal to `document.body`, escaping sticky headers with filters/transforms. Desktop dialog and mobile bottom sheet fit the viewport, with fixed heading/actions, independent scrolling, long-text/image containment and safe-area spacing.
- Added keyboard focus containment/restoration, Escape/outside dismissal and fixed-body background scroll locking. The courier trip drawer uses the same frame; switching away from its embedded inbox does not leave a modal open.
- Admin composer/history gains responsive overflow handling for narrow screens, long recipients and history content.
- Verification: all four panel TypeScript checks and production builds passed (existing bundle-size warnings). Browser regression passed at 320px, 390px, desktop and landscape for three inboxes, plus actual admin composer/history at mobile/landscape/desktop. Covered portal placement under transformed/filtered headers, scrolling, read-all, focus, close, empty/error and courier inline mode. Address/courier/OTP regression passed; six focused API/distance tests passed.
- Browser HTTP was mocked; live delivery/Firebase/provider behavior and physical iOS Safari were not verified. No notification provider, backend financial workflow or deployment changed.

## Product sale units: count / kilogram
- Admin add/edit uses exactly «عدد» and «کیلو». Seller bank picker supports a unit per selected product; seller price/stock editor can save that unit with the price and inventory. Admin catalog metadata edits preserve each store's chosen sale unit.
- Prices are per sale unit, quantities and stock remain whole units. Three units of yogurt sold by kg means 3kg, price 100 totals 300 before existing discounts/fees. Customer cards/cart/checkout/history and seller order rows identify the unit; order JSON snapshots retain it and seller SMS uses it without provider changes.
- Delivery quote and order weight treat each kg sale unit as exactly 1kg, independently of packaged-item weight. Transaction checks reject a concurrent unit change. Historical orders without a unit retain the count fallback; no destructive data migration.
- Verification: customer/seller/admin TypeScript and production builds passed (bundle warnings only); six unit/SMS tests passed, plus mobile browser test of the actual seller BankPicker selecting and submitting kilograms. No live database/provider checkout or deployment was performed. Fractional-kilogram ordering is not introduced.
