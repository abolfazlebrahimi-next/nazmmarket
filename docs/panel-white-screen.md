# صفحهٔ سفید پنل فروشنده / پیک پس از انتشار

سفیدشدن کامل با خطای API یکسان نیست. حتی اگر API خاموش باشد، صفحهٔ ورود باید رندر شود یا پیام خطا نشان بدهد. بدون Console و Network علت قطعی روی سرور مشخص نیست.

## انتشار صحیح

برای هر پنل از ریشهٔ مخزن:

```sh
cd seller-frontend
npm ci
npm run build
```

برای پیک همین مراحل در `courier-frontend` انجام شود. Node.js نسخهٔ 22.5 یا جدیدتر استفاده کنید. مرحلهٔ آخر build، `index.html` و فایل‌های ارجاع‌شدهٔ JS/CSS/favicon را بررسی می‌کند و اگر ناقص باشند build ناموفق می‌شود. این بررسی، انتشار واقعی روی وب‌سرور را تأیید نمی‌کند.

**تمام محتویات داخل dist** را روی document root ساب‌دامین مربوطه قرار دهید، نه فقط index.html، نه index.html سورس، و نه پوشهٔ dist داخل یک پوشهٔ دیگر:

```text
ریشهٔ sel.nazarabadshop.ir یا cor.nazarabadshop.ir
├── index.html
├── assets/         # همه فایل‌های همان بیلد، از جمله فونت‌ها
├── branding/
├── .htaccess       # فقط برای Apache؛ فایل مخفی را نیز منتقل کنید
└── سایر فایل‌های public که در dist ساخته شده‌اند
```

`index.html` و `assets` از یک بیلد باشند. تا زمان انتشار کامل نسخهٔ جدید، فایل‌های hashدار نسخهٔ قبلی را حذف نکنید؛ مرورگری که HTML قبلی در کش دارد ممکن است هنوز آن‌ها را درخواست کند. HTML نباید کش طولانی‌مدت immutable داشته باشد. پس از انتشار Ctrl+Shift+R بزنید. کش CDN را هم در صورت وجود مدیریت کنید.

## اگر هنوز باز نمی‌شود

در F12، Console و Network را باز کرده و صفحه را دوباره بارگذاری کنید:

- JS/CSS با **404**: مسیر document root، پوشهٔ assets یا بیلد ناقص است.
- JS با **200 ولی Content-Type=text/html** یا خطای Unexpected token '<': وب‌سرور به جای فایل JS، index.html یا صفحهٔ خطا برمی‌گرداند. SPA fallback نباید روی assets گمشده اعمال شود.
- خطای MIME: فایل JS باید `application/javascript` یا `text/javascript` و CSS باید `text/css` باشد. چک MIME/امنیت مرورگر را غیرفعال نکنید.
- **403 روی assets**: مجوز خواندن فایل‌ها یا تنظیمات میزبان/فایروال را بررسی کنید.
- خطای CSP: سیاست میزبان باید اسکریپت/استایل خود سایت را اجازه دهد. اگر inline script را مسدود کرده، برای راهنمای شروع نیز nonce/hash مناسب تنظیم کنید؛ کل CSP را بی‌حساب باز نکنید.
- **Uncaught / TypeError** بعد از بارگیری درست فایل‌ها: اولین خطای Console و نام فایل/شماره خط را بگیرید. رمز، توکن یا هدر Authorization را منتشر نکنید. خطای React اکنون در ErrorBoundary به پیام قابل‌فهم تبدیل می‌شود؛ خطاهای بارگیری/شروع ماژول قبل از React از HTML اولیه راهنما دارند.
- **CORS / TLS فقط روی API**: صفحه ممکن است باز شود ولی درخواست‌ها شکست بخورند؛ مطابق `remote-backend.md` سرور API و گواهی HTTPS را بررسی کنید. این مسئله را با فایل JS گمشده اشتباه نگیرید.

## وب‌سرور

`.htaccess` موجود در public و dist برای Apache از کش طولانی HTML و بازنویسی assets گمشده به HTML جلوگیری می‌کند. روی Nginx اثری ندارد. در server block موجود هر پنل، با document root صحیح و MIMEهای استاندارد، الگوی معادل لازم است:

```nginx
# inside the existing correctly configured server block
location /assets/ { try_files $uri =404; }
location = /index.html { add_header Cache-Control "no-cache, must-revalidate"; }
location / { try_files $uri $uri/ /index.html; }
```

این تکه جایگزین تنظیمات کامل DNS/TLS/root یا include استاندارد mime.types نیست. تنظیم نهایی وب‌سرور باید روی میزبان واقعی تست شود.

## محدودیت تأیید

بیلد و بررسی فایل‌ها و تست بسته‌بودن storage در این محیط انجام شده‌اند؛ مرورگر و فایل‌های منتشرشدهٔ سرور شما از این محیط بررسی نشده‌اند. اصلاح fallback خطا به معنی تشخیص قطعی علت سفیدبودن سرور نیست. برای تشخیص نهایی، اولین خطای Console یا یک درخواست JS ناموفق با URL/status/content-type لازم است.
