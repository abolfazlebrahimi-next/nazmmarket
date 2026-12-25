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

## خطای مشخص useRef روی null (رفع‌شده در تنظیمات بیلد)

خطای یکسان `Cannot read properties of null (reading 'useRef')` در پنل‌های نقش
به بارگذاری دو نمونهٔ مستقل React در production ردیابی شد: برنامه از
`<panel>/node_modules/react` و کامپوننت `shared/RoleLogin.tsx` از
`<repo>/node_modules/react` استفاده می‌کرد. برابر بودن شمارهٔ نسخه کافی نیست؛
Hook و react-dom باید همان نمونهٔ runtime را استفاده کنند. این خطا مربوط به
API/CORS نبود و با دستکاری توکن، بک‌اند یا suppress کردن خطا حل نمی‌شود.

اکنون هر چهار تنظیم Vite دارای `resolve.dedupe: ['react','react-dom']` هستند؛
زیرمسیرهای JSX runtime و react-dom/client نیز به وابستگی‌های همان پنل برمی‌گردند.
تست `frontend/test/reactSingleton.test.mjs` بیلد واقعی production هر چهار پنل
را با `write:false` اجرا و مسیر resolve همهٔ این وابستگی‌ها را بررسی می‌کند؛
تست صرفاً متن تنظیمات یا نسخهٔ package.json را مقایسه نمی‌کند.

آخرین سورس را بگیرید، در پوشهٔ هر پنل `npm ci` و `npm run build` اجرا و تمام
محتویات dist جدید را منتشر کنید. بیلدهای قبلی index-BAQjeOxj.js و
index-CdZBpznI.js اصلاح‌شده نیستند. HTML و assets جدید باید با هم منتشر شوند؛
پس از آن کش HTML/CDN را تازه کنید و Ctrl+Shift+R بزنید. فایل hashدار قدیمی را
ویرایش دستی نکنید. نیازی به ارتقای تصادفی React، حذف فایل lock یا غیرفعال‌کردن
StrictMode نیست. تأیید نهایی روی مرورگر/میزبان واقعی پس از انتشار لازم است.
